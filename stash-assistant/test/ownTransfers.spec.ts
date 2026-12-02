// Terra's iMessage transfer retest, 16 Nov 2026: own-account moves must never read as spending, "sent to someone" or savings.
import { describe, expect, it } from 'vitest';
import { saysOwnMove } from '../src/bank/own';
import { mapPlaidTxn } from '../src/bank/plaid';
import { moneyFacts } from '../src/brain/openChat';

describe('saysOwnMove', () => {
  it('a top-up of a bank app or "own account" wording reads as own words (when asked to read them)', () => {
    for (const t of ['MONZO TOPUP OWN ACCOUNT', 'MONZO TOPUP S CARTER', 'Top up Revolut', 'TRANSFER TO SELF', 'FASTER PAYMENT OWN ACC']) expect(saysOwnMove(t, undefined, true), t).toBe(true);
  });
  it('owner question 6 (16 Nov 2026): off by default: never own at the door (the engine asks instead)', () => {
    expect(saysOwnMove('MONZO TOPUP OWN ACCOUNT')).toBe(false);
  });
  it('a phone, travel or game top-up, or a payment to a person, is not', () => {
    for (const t of ['EE TOPUP', 'OYSTER TOP UP', 'STEAM TOP UP', 'FASTER PAYMENT TO JAMIE SMITH', 'TESCO STORES']) expect(saysOwnMove(t, undefined, true), t).toBe(false);
  });
});

describe('the Plaid mapper', () => {
  const acct = { id: 'a', card: false };
  it('owner question 6: "MONZO TOPUP OWN ACCOUNT" is a transfer at the door (the engine asks), and a card purchase never is own', () => {
    expect(mapPlaidTxn({ transaction_id: 'm', account_id: 'a', amount: 40, date: '2026-11-16', name: 'MONZO TOPUP OWN ACCOUNT', personal_finance_category: { primary: 'TRANSFER_OUT' } }, [], acct).type).toBe('faster_payment');
    expect(mapPlaidTxn({ transaction_id: 'c', account_id: 'a', amount: 40, date: '2026-11-16', name: 'MONZO TOPUP', transaction_code: 'purchase' }, [], acct).type).not.toBe('transfer_own');
    expect(mapPlaidTxn({ transaction_id: 'k', account_id: 'k', amount: 40, date: '2026-11-16', name: 'MONZO TOPUP' }, [], { id: 'k', card: true }).type).not.toBe('transfer_own');
  });
});

describe('moneyMovedLastSevenDays in the model\'s facts', () => {
  it('own moves, payments to and from people, sorted by Stash; savings only when the account says so; no person named', () => {
    const today = '2026-11-16';
    const txns = [
      { id: '1', date: today, amount: -5000, description: 'TRANSFER TO Plaid Saving', type: 'transfer_own' },
      { id: '2', date: today, amount: 5000, description: 'TRANSFER FROM Plaid Saving', type: 'transfer_own' },
      { id: '3', date: today, amount: -4000, description: 'MONZO TOPUP OWN ACCOUNT', type: 'transfer_own' },
      { id: '4', date: today, amount: -2500, description: 'JAMIE SMITH', counterparty: 'JAMIE SMITH', type: 'faster_payment' },
      { id: '5', date: today, amount: 3000, description: 'ALEX JONES', counterparty: 'ALEX JONES', type: 'faster_payment' },
      { id: '6', date: today, amount: -1250, description: 'TESCO STORES', type: 'card' },
    ];
    const snap = {
      today, plan: { weekStart: '2026-11-16', incomeWeekly: 0, obligationsWeekly: 0, goalsWeekly: 0, buffer: 0, budget: 0 },
      analysis: { txns, obligations: [], incomes: [] }, goals: [],
    } as never;
    const f = moneyFacts({ txns, goals: [], outbox: [], profile: { userId: 'u', phone: '+447700900123' } } as never, snap).prompt.moneyMovedLastSevenDays as {
      betweenTheirOwnAccounts: { what: string; savings: boolean }[]; toOtherPeople: unknown[]; fromOtherPeople: unknown[];
    };
    expect(f.betweenTheirOwnAccounts.map((x) => [x.what, x.savings])).toEqual([
      ['TRANSFER TO Plaid Saving', true], ['TRANSFER FROM Plaid Saving', true], ['MONZO TOPUP OWN ACCOUNT', false],
    ]);
    expect(f.toOtherPeople).toEqual([{ amount: '£25', on: expect.any(String) }]);
    expect(f.fromOtherPeople).toEqual([{ amount: '£30', on: expect.any(String) }]);
    expect(JSON.stringify(f)).not.toMatch(/JAMIE|ALEX/);
  });
});

describe('transfer questions are answered by code (16 Nov retest)', () => {
  const today = '2026-11-16';
  const txns = [
    { id: '1', date: today, amount: -5000, description: 'TRANSFER TO Plaid Saving', type: 'transfer_own' },
    { id: '2', date: today, amount: 5000, description: 'TRANSFER FROM Plaid Saving', type: 'transfer_own' },
    { id: '3', date: today, amount: -4000, description: 'MONZO TOPUP OWN ACCOUNT', type: 'faster_payment' }, // stored before the fix
    { id: '4', date: today, amount: -2500, description: 'JAMIE SMITH', counterparty: 'JAMIE SMITH', type: 'faster_payment' },
    { id: '5', date: today, amount: 3000, description: 'ALEX JONES', counterparty: 'ALEX JONES', type: 'faster_payment' },
    { id: '6', date: today, amount: -1250, description: 'TESCO STORES', type: 'card' },
  ];
  const snap = { today, plan: { weekStart: '2026-11-16' }, analysis: { txns } } as never;
  const ask = async (q: string) => (await import('../src/brain/openChat')).transferReply(q, { txns } as never, snap);

  it('"did I send money to anyone today": only the £25 to a person, named to the person themselves (2 Dec 2026)', async () => {
    const out = (await ask('did I send money to anyone today'))!;
    expect(out).toMatch(/^You sent £25 to other people today \(1 payment\):\n• £25 to Jamie Smith, /);
    expect(out).not.toMatch(/£40|£50/);
  });
  it('"how much did I move to my own accounts today": every own move; a Monzo top-up not yet answered is not one (owner question 6)', async () => {
    const out = (await ask('how much did I move to my own accounts today'))!;
    expect(out).toContain('• £50 out: TRANSFER TO Plaid Saving');
    expect(out).toContain('• £50 back in: TRANSFER FROM Plaid Saving');
    expect(out).not.toContain('MONZO');
    expect(out).toMatch(/£50 went out and £50 came back\. None of it counts as spending\./);
  });
  it('"how much did I move to my savings": the Plaid Saving moves only, and that it came back', async () => {
    const out = (await ask('how much did I move to my savings'))!;
    expect(out).not.toContain('MONZO');
    expect(out).toMatch(/£50 went in, £50 came back out, so nothing stayed in savings\./);
  });
  it('owner question 6: an unanswered "MONZO TOPUP OWN ACCOUNT" counts (it is asked about); other questions are not taken', async () => {
    const { spendListReply } = await import('../src/brain/openChat');
    expect(spendListReply('what did I spend today', { txns } as never, snap)).toContain('MONZO');
    expect(await ask('what did I spend today')).toBeNull();
    expect(await ask('I paid Jay £20')).toBeNull();
  });
});

describe('a transfer line shows the bank\'s own words, not the shortened shop name (Terra 16 Nov: "£40 out: Monzo")', () => {
  it('uses the description first', async () => {
    const today = '2026-11-16';
    const txns = [{ id: 'm', date: today, amount: -4000, description: 'MONZO TOPUP OWN ACCOUNT', counterparty: 'Monzo', type: 'transfer_own' }];
    const snap = { today, plan: { weekStart: today }, analysis: { txns } } as never;
    const out = (await import('../src/brain/openChat')).transferReply('how much did I move to my own accounts', { txns } as never, snap)!;
    expect(out).toContain('• £40 out: MONZO TOPUP OWN ACCOUNT');
  });
});
