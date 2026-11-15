// Owner demo, 15 Nov 2026: the same account linked twice ("add a bank" with the same bank) counted every payment twice or more.
import { describe, expect, it } from 'vitest';
import { dropSameAccountCopies, landAs } from '../src/bank/banks';
import type { BankSync, Txn } from '../src/types';

const asda = { id: 'tl_1', date: '2026-11-15', amount: -3200, description: 'ASDA STORES LTD', type: 'card', account: 'a1', bankId: 'b1' } as Txn;

describe('the same account linked a second time', () => {
  it('a payment another record already holds with the same id, day, amount and wording is not landed again', () => {
    const fetched = [{ ...asda, bankId: undefined }, { id: 'tl_2', date: '2026-11-15', amount: -1545, description: 'AMAZON', type: 'card', account: 'a1' }] as Txn[];
    const out = landAs(fetched, { id: 'b2' } as BankSync, { otherNames: [], heldIds: new Set(['tl_1']), held: new Map([['tl_1', asda]]) });
    expect(out.map((t) => t.id)).toEqual(['tl_2']);
  });

  it('an id held by a DIFFERENT payment is still made this bank\'s own (never dropped)', () => {
    const fetched = [{ ...asda, amount: -999, bankId: undefined }] as Txn[];
    const out = landAs(fetched, { id: 'b2' } as BankSync, { otherNames: [], heldIds: new Set(['tl_1']), held: new Map([['tl_1', asda]]) });
    expect(out.map((t) => t.id)).toEqual(['tl_1~b2']);
  });

  it('copies stored before the fix are taken out, unless a split or receipt points at one', () => {
    const txns = [asda, { ...asda, id: 'tl_1~b2', bankId: 'b2' }, { ...asda, id: 'tl_1~b3', bankId: 'b3' }, { ...asda, id: 'tl_9~b2', amount: -100 }] as Txn[];
    const state = { txns, splits: [], bank: { id: 'b1', provider: 'truelayer', accounts: [] } } as never;
    expect(dropSameAccountCopies(state, new Set()).map((t) => t.id)).toEqual(['tl_1', 'tl_9~b2']);
    expect(dropSameAccountCopies(state, new Set(['tl_1~b3'])).map((t) => t.id)).toEqual(['tl_1', 'tl_1~b3', 'tl_9~b2']);
  });

  it('the same id, day and wording from a DIFFERENT account at another bank is kept', () => {
    const fetched = [{ ...asda, account: 'other', bankId: undefined }] as Txn[];
    const out = landAs(fetched, { id: 'b2' } as BankSync, { otherNames: [], heldIds: new Set(['tl_1']), held: new Map([['tl_1', asda]]), sameBankIds: new Set() });
    expect(out.map((t) => t.id)).toEqual(['tl_1~b2']);
  });
});

describe('TrueLayer sandbox mock bank: the same purchases in every account', async () => {
  const { oneCopyAcrossAccounts } = await import('../src/bank/truelayer');
  it('keeps one copy across accounts, but two identical purchases in one account both stay', () => {
    const t = (id: string, account: string) => ({ id, date: '2026-11-15', amount: -3200, description: 'ASDA STOES LTD', type: 'card', account }) as Txn;
    const out = oneCopyAcrossAccounts([t('1', 'a'), t('2', 'b'), t('3', 'c'), t('4', 'a')]);
    expect(out.map((x) => x.id)).toEqual(['1', '4']);
  });
});
