import { describe, expect, it } from 'vitest';
import { dropSandboxCopies } from '../src/bank/sandboxCopies';
import type { Txn } from '../src/types';

const env = { TRUELAYER_CLIENT_ID: 'x', TRUELAYER_CLIENT_SECRET: 'y', TRUELAYER_REDIRECT_URI: 'https://z' };
const t = (id: string, account: string, description = 'ASDA STOES LTD', amount = -3200) => ({ id, date: '2026-11-15', amount, description, type: 'card', account }) as Txn;
const state = (txns: Txn[], extra = {}) => ({ txns, bank: { id: 'b1', provider: 'truelayer', accounts: [] }, ...extra }) as never;

describe('TrueLayer sandbox copies', () => {
  it('keeps one of each repeated purchase (wording may differ a little between accounts)', () => {
    const s = state([t('1', 'a'), t('2', 'b', 'ASDA STOES LTD '), t('3', 'c'), t('4', 'a', 'AMAZON', -1545), t('5', 'b', 'AMAZON', -1545)]);
    expect(dropSandboxCopies(s, env)).toBe(3);
    expect((s as { txns: Txn[] }).txns.map((x) => x.id)).toEqual(['1', '4']);
  });
  it('never with a live bank, and never a cash log or a payment a split points at', () => {
    const live = state([t('1', 'a'), t('2', 'b')]);
    expect(dropSandboxCopies(live, { ...env, TRUELAYER_ENV: 'live' })).toBe(0);
    const s = state([t('1', 'a'), t('2', 'b'), { ...t('c1', ''), type: 'cash_manual' } as Txn], { splits: [{ spendTxnId: '2' }] });
    dropSandboxCopies(s, env);
    expect((s as { txns: Txn[] }).txns.map((x) => x.id)).toEqual(['2', 'c1']);
  });
});
