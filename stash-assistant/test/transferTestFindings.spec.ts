// Terra's iMessage transfer test, 16 Nov 2026: three findings, each fixed here.
import { describe, expect, it } from 'vitest';
import { hasBankDetails, maskDeep, maskForModel } from '../src/brain/prompt';
import { spendListReply } from '../src/brain/openChat';
import { balances } from '../src/copy/balance';

describe('a payee that reads as bank details no longer breaks the model prompt', () => {
  it('masks each string on its own, so the facts stay valid and other figures survive', () => {
    const payee = '72116609 POS PURCHASE EARNIN RE SC 6 721582259';
    const facts = { spentToday: '£58', payments: [{ to: payee, amount: '£58' }, { to: 'TESCO', amount: '£12.50' }] };
    // The old way: the whole JSON text went through the mask, which could swap ALL of it for one sentence (JSON.parse threw).
    if (hasBankDetails(JSON.stringify(facts))) expect(() => JSON.parse(maskForModel(JSON.stringify(facts)))).toThrow();
    const out = maskDeep(facts, (s) => maskForModel(s));
    expect(out.spentToday).toBe('£58');
    expect(out.payments[1]).toEqual({ to: 'TESCO', amount: '£12.50' });
    expect(JSON.stringify(out)).not.toContain('721582259');
  });
});

describe('a day with more than 12 payments says how many more', () => {
  it('lists 12, then "+ N more (£total)"', () => {
    const today = '2026-11-16';
    const txns = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, date: today, amount: -(1000 + i * 100), description: `SHOP ${i}`, type: 'card', account: 'a' }));
    const snap = { today, plan: { weekStart: '2026-11-16' }, analysis: { txns } } as never;
    const out = spendListReply('what did I spend today', { txns } as never, snap)!;
    expect(out.split('\n').filter((l) => /^£[0-9.]+ SHOP/.test(l))).toHaveLength(12);
    expect(out).toMatch(/^\+ 2 more \(£21(\.00)?\)$/m);
  });
});

describe('the balance total says what it leaves out', () => {
  it('a USD account beside GBP ones is named as not counted', () => {
    const out = balances([
      { bank: 'Monzo', account: 'Current', balance: 1700, own: true, currency: 'GBP', card: false },
      { bank: 'Monzo', account: 'Joint', balance: 5100, own: true, currency: 'GBP', card: false },
      { bank: 'Royal Bank of Plaid', account: 'Checking', balance: 50000, own: false, currency: 'USD', card: false },
    ]);
    expect(out).toMatch(/£68\.00 in total \(not counting your USD account\)\./); // (owner phone test, 17 Nov 2026: the accounts layout)
    expect(out).toContain('• Checking: USD 500.00');
  });
});
