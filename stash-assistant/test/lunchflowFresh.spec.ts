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
    expect(spendListReply('what did I spend this week', { ...twoBanks, txns } as never, snap)).toMatch(/^Nothing spent this week yet\. Your latest/);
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
  });
});
