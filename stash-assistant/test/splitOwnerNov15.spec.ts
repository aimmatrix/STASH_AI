// Owner, 15 Nov 2026: "split that bill" uses the bank payment; "no" to a match asks before logging; pay pages show bank details AND
// pay-app buttons together.
import { describe, expect, it } from 'vitest';
import { recentCardSpends, payName, splitAnswer } from '../src/brain/splitTurn';
import { keepPayee } from '../src/brain/payeeTurn';
import { buildSplitView, renderSplitPerson } from '../src/split/page';
import { newUserState } from '../src/store/store';
import type { SplitBill, SplitDraft, Txn, UserState } from '../src/types';

const sam = (): UserState => newUserState({ userId: 'u', name: 'Sam Carter', tz: 'Europe/London', country: 'GB', currency: 'GBP' } as never, []);
const AT = '2026-11-15T12:00:00.000Z';

describe('"split that bill" with a bank linked', () => {
  it('picks card payments only, newest first, never a bill or a transfer', () => {
    const s = sam();
    s.txns = [
      { id: 'dd', date: '2026-11-15', amount: -1800, description: 'THREE MOBILE', type: 'direct_debit' },
      { id: 'own', date: '2026-11-15', amount: -5000, description: 'TO SAVINGS', type: 'transfer_own' },
      { id: 'n', date: '2026-11-15', amount: -1800, description: 'NANDOS 1234 LONDON', type: 'card', account: 'a' },
      { id: 'old', date: '2026-11-10', amount: -900, description: 'PRET', type: 'card', account: 'a' },
    ] as Txn[];
    expect(recentCardSpends(s, { today: '2026-11-15' }).map((t) => t.id)).toEqual(['n']);
    expect(payName(s.txns[2])).toBe('Nandos London');
    expect(payName({ id: 'x', date: '2026-11-15', amount: -3980, description: 'ASOS.COM', type: 'card', account: 'a' } as Txn)).toBe('Asos');
  });
});

describe('"no" to "Is this the £18 … payment?"', () => {
  it('asks once more; nothing is logged or saved until a yes', () => {
    const s = sam();
    s.txns = [{ id: 'bank', date: '2026-11-15', amount: -1800, description: 'THREE', type: 'card', account: 'a' }] as Txn[];
    const draft: SplitDraft = { label: 'pizza', currency: 'GBP', totalMinor: 1800, ownShareMinor: 900, people: [{ name: 'Jay', owedMinor: 900 }], askTxnId: 'bank' };
    const plan = splitAnswer(s, draft, 'no', { today: '2026-11-15' });
    expect(plan.kind).toBe('ask_log');
    if (plan.kind !== 'ask_log') return;
    expect(plan.text).toBe('OK, not that one. Add £18 for the pizza to your spending and save the split?');
    expect(plan.draft.askTxnId).toBeUndefined();
    expect(splitAnswer(s, plan.draft, 'yes', { today: '2026-11-15' })).toEqual({ kind: 'save', log: true, notSameAs: 'bank' });
    expect(splitAnswer(s, plan.draft, 'no', { today: '2026-11-15' }).kind).toBe('say');
  });
});

describe('bank details and pay links side by side', () => {
  const bank = { kind: 'gb_bank', accountName: 'S CARTER', sortCode: '040004', accountNumber: '12345678', source: 'typed', savedAt: AT, confirmedAt: AT } as const;
  const monzo = { kind: 'link', url: 'https://monzo.me/samcarter', savedAt: AT, confirmedAt: AT } as const;
  const paypal = { kind: 'link', url: 'https://www.paypal.me/samcarter', savedAt: AT, confirmedAt: AT } as const;

  it('a link after bank details is kept beside them; bank details after a link keep the link', () => {
    const s = sam();
    keepPayee(s, bank);
    keepPayee(s, monzo);
    keepPayee(s, paypal);
    expect(s.payee).toEqual(bank);
    expect(s.payLinks?.map((l) => l.url)).toEqual([monzo.url, paypal.url]);
    keepPayee(s, { ...monzo, url: 'https://monzo.me/samc2' });
    expect(s.payLinks?.map((l) => l.url)).toEqual([paypal.url, 'https://monzo.me/samc2']);
    const t = sam();
    keepPayee(t, monzo);
    keepPayee(t, bank);
    expect(t.payee).toEqual(bank);
    expect(t.payLinks?.map((l) => l.url)).toEqual([monzo.url]);
  });

  it('the person page shows a button per app and every bank detail to copy, with one "I\'ve paid"', () => {
    const s = sam();
    keepPayee(s, bank);
    keepPayee(s, monzo);
    keepPayee(s, paypal);
    const split = { id: 'sp', token: 'tok', label: 'pizza', currency: 'GBP', totalMinor: 1800, people: [{ name: 'Jay', ref: 'JAY123', owedMinor: 900, status: 'open' }] } as unknown as SplitBill;
    const v = buildSplitView(s, split);
    const html = renderSplitPerson(v, { ...v.people[0], claimKey: 'K'.repeat(22) }); // R6 SRV-7: Jay's own page (the button is only there)
    expect(html).toContain('Pay £9 with Monzo');
    expect(html).toContain('Pay £9 with PayPal');
    expect(html).toContain('https://monzo.me/samcarter?amount=9&amp;description=JAY123');
    expect(html).toContain('data-copy="040004"');
    expect(html).toContain('data-copy="12345678"');
    expect(html).toContain('<p class="or"><span>or</span></p>');
    expect(html.match(/class="btn"/g)).toHaveLength(1);
  });
});
