// Terra's iMessage transfer retest, 16 Nov 2026: own-account moves must never read as spending, "sent to someone" or savings.
import { describe, expect, it } from 'vitest';
import { saysOwnMove } from '../src/bank/own';
import { mapPlaidTxn } from '../src/bank/plaid';
import { moneyFacts } from '../src/brain/openChat';

describe('saysOwnMove', () => {
  it('a top-up of a bank app or "own account" wording is the person\'s own money', () => {
    for (const t of ['MONZO TOPUP OWN ACCOUNT', 'MONZO TOPUP S CARTER', 'Top up Revolut', 'TRANSFER TO SELF', 'FASTER PAYMENT OWN ACC']) expect(saysOwnMove(t), t).toBe(true);
  });
  it('a phone, travel or game top-up, or a payment to a person, is not', () => {
    for (const t of ['EE TOPUP', 'OYSTER TOP UP', 'STEAM TOP UP', 'FASTER PAYMENT TO JAMIE SMITH', 'TESCO STORES']) expect(saysOwnMove(t), t).toBe(false);
  });
});

describe('the Plaid mapper', () => {
  const acct = { id: 'a', card: false };
  it('reads "MONZO TOPUP OWN ACCOUNT" as an own transfer (not spending), and a card purchase never is', () => {
    expect(mapPlaidTxn({ transaction_id: 'm', account_id: 'a', amount: 40, date: '2026-11-16', name: 'MONZO TOPUP OWN ACCOUNT', personal_finance_category: { primary: 'TRANSFER_OUT' } }, [], acct).type).toBe('transfer_own');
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
