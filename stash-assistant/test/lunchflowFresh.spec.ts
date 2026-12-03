// Owner's Lunch Flow test (Chase UK), 30 Nov 2026: "it doesn't show me my transactions, it doesn't show me my subscriptions, it feels stale".
import { describe, expect, it } from 'vitest';
import { detectObligations } from '../src/engine/recurring';
import { namedBank } from '../src/brain/bankScope';
import { bankOverviewReply, spendListReply } from '../src/brain/openChat';
import type { Txn } from '../src/types';

const card = (id: string, date: string, pounds: number, name: string, bankId?: string): Txn => ({
  id, date, amount: Math.round(-pounds * 100), description: name, counterparty: name, type: 'card', cardProven: false, account: 'a',
  ...(bankId ? { bankId } : {}),
} as Txn);
const months = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];

describe('subscriptions from a bank that names merchants plainly', () => {
  it('the same price every month at a company the library does not know is a subscription (FIXED_MONTHLY_RULE)', () => {
    const txns = months.slice(0, 4).map((m, i) => card(`c${i}`, `${m}-25`, 90, 'Anthropic Claude Subscription'));
    const obs = detectObligations(txns, '2026-11-30');
    expect(obs).toHaveLength(1);
    expect(obs[0]).toMatchObject({ kind: 'subscription', cadence: 'monthly', amount: 9000, label: 'Anthropic Claude Subscription' });
  });

  it('a plan billed in dollars, a few pence different every month, is a subscription too (owner, 3 Dec 2026)', () => {
    const pounds = [17.31, 17.52, 17.18, 17.4];
    const txns = months.slice(1).map((m, i) => card(`d${i}`, `${m}-1${4 + (i % 2)}`, pounds[i]!, 'Elevenlabs.io'));
    const obs = detectObligations(txns, '2026-11-30');
    expect(obs).toHaveLength(1);
    expect(obs[0]).toMatchObject({ kind: 'subscription', cadence: 'monthly', amount: 1740 });
  });

  it('near prices are not a plan when two fall in one month, the days are scattered, or there are only two', () => {
    const twice = [card('t0', '2026-09-03', 12.1, 'Corner Print Co'), card('t1', '2026-09-05', 12.3, 'Corner Print Co'), card('t2', '2026-10-04', 12.2, 'Corner Print Co'), card('t3', '2026-11-04', 12.4, 'Corner Print Co')];
    const scattered = months.map((m, i) => card(`q${i}`, `${m}-${String(2 + i * 6).padStart(2, '0')}`, 30 + i * 0.4, 'Harbour Studio'));
    const two = months.slice(3).map((m, i) => card(`w${i}`, `${m}-09`, 15 + i * 0.2, 'Lumen Tools'));
    const far = months.map((m, i) => card(`g${i}`, `${m}-11`, 20 * 1.1 ** i, 'Peak Supplies'));
    expect(detectObligations([...twice, ...scattered, ...two, ...far], '2026-11-30')).toEqual([]);
  });

  it('a shop with different amounts every time, or a big fixed card payment, is not', () => {
    const shop = months.map((m, i) => card(`s${i}`, `${m}-10`, 20 + i * 3.17, 'Mirpa Food Centre'));
    const big = months.map((m, i) => card(`b${i}`, `${m}-01`, 400, 'Blue Door Estates'));
    expect(detectObligations([...shop, ...big], '2026-11-30')).toEqual([]);
  });

  it('two plans at one merchant side by side are two subscriptions; a price rise stays one', () => {
    const prime = months.slice(1).map((m, i) => card(`p${i}`, `${m}-12`, 8.99, 'Amazon Prime'));
    const video = months.slice(1).map((m, i) => card(`v${i}`, `${m}-22`, 2.99, 'Amazon Prime Video'));
    const obs = detectObligations([...prime, ...video], '2026-11-30');
    expect(obs.map((o) => [o.label, o.amount]).sort((a, b) => Number(b[1]) - Number(a[1]))).toEqual([['Amazon Prime', 899], ['Amazon Prime Video', 299]]);
    expect(new Set(obs.map((o) => o.id)).size).toBe(2);
    const rise = ['2026-06', ...months].map((m, i) => card(`n${i}`, `${m}-03`, i < 4 ? 10.99 : 12.99, 'NETFLIX'));
    const one = detectObligations(rise, '2026-11-30');
    expect(one).toHaveLength(1);
    expect(one[0]!.amount).toBe(1299);
  });

  it('a library entry that names a kind of service lists the company ("HBO Max", not "Video streaming")', () => {
    const txns = months.map((m, i) => card(`h${i}`, `${m}-29`, 9.99, 'HBO Max'));
    expect(detectObligations(txns, '2026-11-30')[0]!.label).toBe('HBO Max');
  });
});

const twoBanks = {
  profile: { name: 'Ammad', currency: 'GBP', country: 'GB' },
  bank: { id: 'b1', institution: 'Oakbridge Bank', accounts: [], status: 'ok' },
  moreBanks: [{ id: 'b2', institution: 'Chase Bank', accounts: [{ id: 'x', name: 'Ammad', type: 'TRANSACTION', balance: 6976, currency: 'GBP' }], status: 'ok', balanceAt: '2026-11-30T18:05:00Z' }],
  goals: [],
};

describe('a question that names one of the linked banks', () => {
  it('finds the bank and the question without it', () => {
    const s = twoBanks as never;
    expect(namedBank('What are my subscriptions on my Chase bank', s)).toMatchObject({ label: 'Chase Bank', rest: 'what are my subscriptions' });
    expect(namedBank('What are my Chase transactions?', s)?.rest).toBe('what are my transactions?');
    expect(namedBank("how's my chase", s)?.rest).toBe("how's my");
    expect(namedBank('chase transactions', s)?.rest).toBe('transactions');
    expect(namedBank('what did I spend at Tesco', s)).toBeNull();
  });

  it('"my Chase transactions" lists that bank only, newest first, whatever the week', () => {
    const txns = [
      card('o1', '2026-11-29', 280, 'LOANS GO', 'b1'),
      card('c1', '2026-11-29', 10.5, 'Tesco', 'b2'),
      card('c2', '2026-11-28', 90, 'Anthropic Claude Subscription', 'b2'),
    ];
    const state = { ...twoBanks, txns } as never;
    const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;
    const out = spendListReply('What are my Chase transactions?', state, snap)!;
    expect(out).toMatch(/^Your latest 2 payments on Chase Bank:/);
    expect(out).toContain('£10.50 Tesco');
    expect(out).not.toContain('LOANS GO');
    expect(out.indexOf('Sun 29 Nov')).toBeLessThan(out.indexOf('Sat 28 Nov'));
    // Monday morning, nothing yet this week: the latest ones instead of a dead end.
    expect(spendListReply('what did I spend this week', { ...twoBanks, txns } as never, snap)).toMatch(/^Your bank hasn't sent any payments for this week yet: its latest are from Sun 29 Nov, and new ones can take a day to show\. Your latest/);
  });

  it('"what can you tell me about my Chase": its balance at its own time, latest payments, no holder name as the account', () => {
    const txns = [card('c1', '2026-11-29', 10.5, 'Tesco', 'b2')];
    const state = { ...twoBanks, txns } as never;
    const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;
    const out = bankOverviewReply('What can you tell me about my Chase', state, snap, new Date('2026-11-30T18:10:00Z'))!;
    expect(out).toMatch(/^Chase Bank: £69\.76 in Current account \(as of 6:05pm\)\./);
    expect(out).toContain('Latest: £10.50 Tesco');
    // "my chase" alone stays the balance answer (balanceTurn.ts).
    expect(bankOverviewReply('my chase', state, snap, new Date('2026-11-30T18:10:00Z'))).toBeNull();
    expect(bankOverviewReply("what's going on with my chase", state, snap, new Date('2026-11-30T18:10:00Z'))).toMatch(/^Chase Bank: £69\.76/);
  });
});

// Sol's live round 1 (30 Nov 2026): what went wrong on the owner's account, fixed.
import { bankSpendReply, earlyListAsk, moneyInReply, paidReply, pendingReply } from '../src/brain/openChat';
import { subscriptionsReply } from '../src/brain/dataAnswers';
import { spendingQuery } from '../src/brain/spendingQueries';

describe('round 2: fixed-price rule, "did I pay", a named bank in other answers', () => {
  it('fees, bets, shops and payments on scattered days are never subscriptions', () => {
    const fee = months.map((m, i) => card(`f${i}`, `${m}-0${(i % 5) + 1}`, 15, 'Non-sterling Transaction Fee'));
    const bet = months.map((m, i) => card(`u${i}`, `${m}-10`, 89, 'Unibet'));
    const scattered = months.map((m, i) => card(`z${i}`, `${m}-${String(3 + i * 6).padStart(2, '0')}`, 73, 'The Zoological Society Of'));
    const stopped = ['2026-03', '2026-04', '2026-05', '2026-06'].map((m, i) => card(`e${i}`, `${m}-12`, 77, 'Elemis Spa'));
    expect(detectObligations([...fee, ...bet, ...scattered, ...stopped], '2026-11-30')).toEqual([]);
  });

  it('"did I pay HBO this month" finds it; another month says when the last one was; no match is not this answer', () => {
    const txns = [card('h1', '2026-11-29', 9.99, 'HBO Max', 'b2'), card('h0', '2026-10-29', 9.99, 'HBO Max', 'b2'), card('c0', '2026-10-25', 90, 'Anthropic Claude Subscription', 'b2')];
    const state = { ...twoBanks, txns } as never;
    const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;
    expect(paidReply('did I pay HBO this month', state, snap)).toBe('Yes: £9.99 to HBO Max on Sun 29 Nov (Chase Bank).');
    expect(paidReply('have I paid claude this month?', state, snap)).toMatch(/^I can't see a payment to Anthropic Claude Subscription this month\. The last one was £90 .* Sun 25 Oct \(Chase Bank\)\.$/);
    expect(paidReply('did I pay rent this month', state, snap)).toBeNull();
  });

  it('"biggest thing I bought on chase this month" counts that bank only, in the bank\'s own spelling', () => {
    const txns = [card('o1', '2026-11-29', 280, 'LOANS GO', 'b1'), card('c1', '2026-11-01', 526.95, 'Costco', 'b2'), card('c2', '2026-11-29', 30.03, 'Costco', 'b2')];
    const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;
    expect(spendingQuery("what's the biggest thing I bought on chase this month", snap, { ...twoBanks, txns } as never))
      .toBe('Your biggest spend this month on Chase Bank was £526.95 at Costco on Sun 1 Nov.');
  });
});

describe('round 3: pending, money in, a bank\'s spending total', () => {
  const txns = [
    { ...card('p1', '2026-11-29', 30.03, 'Costco', 'b2'), pending: true },
    card('t1', '2026-11-29', 10.5, 'Tesco', 'b2'),
    card('t2', '2026-11-25', 6.3, 'Tesco', 'b2'),
    card('o1', '2026-11-25', 280, 'Tesco', 'b1'),
    { id: 'i1', date: '2026-11-28', amount: 5000, description: 'From A Usman', counterparty: 'A Usman', type: 'faster_payment', account: 'a', bankId: 'b2' } as Txn,
    { id: 'i0', date: '2026-10-27', amount: 50000, description: 'From A Usman', counterparty: 'A Usman', type: 'faster_payment', account: 'a', bankId: 'b2' } as Txn,
  ];
  const state = { ...twoBanks, txns } as never;
  const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;

  it('"what\'s pending on my chase" lists the pending payments with their total', () => {
    expect(pendingReply("what's pending on my chase", state, snap)).toBe('1 pending on Chase Bank, £30.03 going out:\n£30.03 Costco, Sun 29 Nov\n\nPending payments can still change before they settle.');
  });

  it('"what came into my chase this month" is this month only, never another month\'s payment', () => {
    const out = moneyInReply('what came into my chase this month', state, snap)!;
    expect(out).toMatch(/^£50 came into Chase Bank this month/);
    expect(out).not.toContain('£500');
  });

  it('"what did I spend at tesco on chase this month" adds it up, that bank only', () => {
    expect(bankSpendReply('what did I spend at tesco on chase this month', state, snap)).toBe('£16.80 spent at Tesco on Chase Bank this month, 2 payments:\n£10.50 Tesco, Sun 29 Nov\n£6.30 Tesco, Wed 25 Nov');
    expect(bankSpendReply('how much did I spend on chase last week', state, snap)).toMatch(/^£46\.83 spent on Chase Bank last week \(£30\.03 of it still pending\), 3 payments, bills included:/);
  });
});

describe('round 5: new wordings from Sol round 4', () => {
  const txns = [
    card('a1', '2026-11-21', 8.99, 'Amazon Prime', 'b2'),
    card('a0', '2026-10-28', 11.97, 'Amazon', 'b2'),
    card('t1', '2026-11-29', 10.5, 'Tesco', 'b2'),
    card('f1', '2026-12-06', 120, 'Future Thing', 'b2'),
  ];
  const state = { ...twoBanks, txns } as never;
  const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;

  it('"did I pay amazon this month" counts Amazon Prime when plain Amazon did not come out', () => {
    expect(paidReply('did I pay amazon this month', state, snap)).toMatch(/^Yes: £8\.99 to Amazon Prime on Sat 21 Nov/);
  });

  it('"what have I spent on chase today" with no data for today yet says so', () => {
    expect(bankSpendReply('what have I spent on chase today', state, snap)).toBe("Nothing spent on Chase Bank today that I can see yet. Chase Bank's payments reach Sun 29 Nov so far; new ones can take a day to show.");
  });

  it('"what was my last payment" is the latest one, never a future date; "last payment to Jay" is not this', () => {
    expect(spendListReply('what was my last payment', state, snap)).toMatch(/^Your latest payment:\n\nSun 29 Nov\n£10\.50 Tesco/);
    expect(earlyListAsk('when was my last payment to Jay', state)).toBe(false);
  });

  it('"give me a summary of my chase" is the bank summary', () => {
    expect(bankOverviewReply('give me a summary of my chase', state, snap, new Date('2026-11-30T20:00:00Z'))).toMatch(/^Chase Bank: £69\.76/);
  });

  it('"what\'s my biggest subscription" and "how much are my subscriptions" are answered by code', () => {
    const obligations = [
      { id: 'o1', key: 'APPS AND TOOLS', label: 'Anthropic Claude Subscription', kind: 'subscription', cadence: 'monthly', amount: 9000, weeklyEquivalent: 2077, txnIds: [], status: 'assumed', counted: true, nextDue: '2026-12-28' },
      { id: 'o2', key: 'VIDEO STREAMING', label: 'HBO Max', kind: 'subscription', cadence: 'monthly', amount: 999, weeklyEquivalent: 231, txnIds: [], status: 'assumed', counted: true, nextDue: '2026-12-29' },
    ];
    const s2 = { today: "2026-11-30", plan: { weekStart: "2026-11-30" }, analysis: { txns, obligations } } as never;
    expect(subscriptionsReply("what's my biggest subscription", state, s2)?.text).toBe('Your biggest subscription is Anthropic Claude Subscription, £90 a month, next due Mon 28 Dec.');
    expect(subscriptionsReply('how much are my subscriptions', state, s2)?.text).toMatch(/^Your subscriptions, £99\.99 a month in all:/);
  });
});

describe('round 6: Sol round 5 findings', () => {
  const txns = [
    { ...card('t1', '2026-11-29', 10.5, 'Tesco', 'b2'), category: 'Food' } as Txn,
    { ...card('h1', '2026-11-29', 9.99, 'HBO Max', 'b2'), category: 'Subscriptions' } as Txn,
    { ...card('c1', '2026-11-29', 30.03, 'Costco', 'b2'), category: 'Food', pending: true } as Txn,
    { ...card('l1', '2026-11-28', 1.85, 'TFL - Transport for London', 'b2'), category: 'Transport' } as Txn,
  ];
  const state = { ...twoBanks, txns } as never;
  const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;

  it('"in the last 7 days" is a period, not a shop called "the"', () => {
    expect(bankSpendReply('how much have I spent on chase in the last 7 days', state, snap)).toMatch(/^£52\.37 spent on Chase Bank in the last 7 days \(£30\.03 of it still pending\), 4 payments, bills included:/);
  });
  it('"on food" is the Food category (Tesco and Costco), not shops with "food" in the name', () => {
    expect(bankSpendReply('what did I spend on food on chase this month', state, snap)).toMatch(/^£40\.53 spent on food on Chase Bank this month \(£30\.03 of it still pending\), 2 payments:/);
  });
  it('"when did I last pay HBO" finds HBO Max', () => {
    expect(paidReply('when did I last pay HBO', state, snap)).toBe('Your last payment to HBO Max was £9.99 on Sun 29 Nov (Chase Bank).');
  });
  it('"chase overview please" is the summary, pending marked', () => {
    const out = bankOverviewReply('chase overview please', state, snap, new Date('2026-11-30T20:00:00Z'))!;
    expect(out).toMatch(/^Chase Bank: £69\.76/);
    expect(out).toContain('£30.03 Costco (pending)');
  });
});

describe('round 7: Sol regression round 6 findings', () => {
  const txns = [
    { ...card('r1', '2026-11-10', 22.75, 'Trainline', 'b2'), category: 'Transport' } as Txn,
    { id: 'r2', date: '2026-11-11', amount: 2275, description: 'Trainline', counterparty: 'Trainline', type: 'refund', account: 'a', bankId: 'b2', category: 'Transport' } as Txn,
    { ...card('l1', '2026-11-28', 1.85, 'TFL - Transport for London', 'b2'), category: 'Transport' } as Txn,
    { id: 'p1', date: '2026-11-28', amount: -5000, description: 'To Junaid Dikko', counterparty: 'Junaid Dikko', type: 'faster_payment', account: 'a', bankId: 'b2' } as Txn,
    { id: 'i1', date: '2026-11-27', amount: 40000, description: 'From Abba Usman', counterparty: 'Abba Usman', type: 'faster_payment', account: 'a', bankId: 'b2' } as Txn,
  ];
  const state = { ...twoBanks, txns } as never;
  const snap = { today: '2026-11-30', plan: { weekStart: '2026-11-30' }, analysis: { txns, obligations: [] } } as never;
  it('a category total takes refunds into account', () => {
    expect(bankSpendReply('what did I spend on transport on chase this month', state, snap)).toMatch(/^£24\.60 spent on transport on Chase Bank this month \(£22\.75 came back as refunds, so £1\.85 once those are taken off\), 2 payments:/);
  });
  it('a spending total says what was sent to people', () => {
    expect(bankSpendReply('how much did I spend on chase this month', state, snap)).toMatch(/£50 of it sent to people/);
  });
  it('"chase transactions this month" says what came in', () => {
    expect(spendListReply('chase transactions this month', state, snap)).toMatch(/Money that came in this month: £422\.75 \(2 payments\)\. Ask "what came into my chase this month" for the list\.$/);
  });
});
