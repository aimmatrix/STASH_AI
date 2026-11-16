// Run 10 open item C1 (brief task 27.6, owner question 7; ACCOUNT_MASK_ENABLED=1 only): each linked Plaid account's last digits are kept,
// so a transfer to an account number ending with one of them is the person's own money moving, not spending. A stranger's number, a
// named payee, a card payment or a 2-digit mask never counts. Unset: nothing kept, every payment read exactly as before.
import { describe, expect, it } from 'vitest';
import { mapPlaidTxn, ownNumberIn, plaidOwnMasks, type PlaidAccount, type PlaidTxn } from '../src/bank/plaid';

const ON = { ACCOUNT_MASK_ENABLED: '1' };
const acct = (mask: string | null): Pick<PlaidAccount, 'mask'> => ({ mask });
const out = (name: string, o: Partial<PlaidTxn> = {}): PlaidTxn => ({
  transaction_id: `t_${name.length}`, account_id: 'chk', amount: 250, iso_currency_code: 'GBP', date: '2026-11-16', authorized_date: '2026-11-16', name,
  merchant_name: null, transaction_code: null, personal_finance_category: { primary: 'TRANSFER_OUT', detailed: 'TRANSFER_OUT_ACCOUNT_TRANSFER' },
  counterparties: [], payment_meta: { payee: null, payer: null, reference_number: null, by_order_of: null }, pending: false, pending_transaction_id: null, ...o,
} as PlaidTxn);
const map = (t: PlaidTxn, masks: string[]) => mapPlaidTxn(t, [], { id: 'chk', card: false }, undefined, masks);

describe('plaidOwnMasks', () => {
  it('keeps 3 and 4 digit masks only, with the switch on', () => {
    expect(plaidOwnMasks([acct('1111'), acct('0042'), acct('12'), acct(null), acct('ab12'), acct('1111')], ON)).toEqual(['1111', '0042']);
  });
  it('switch unset (or not exactly "1"): nothing kept', () => {
    for (const v of [undefined, '0', 'true', ' 1']) expect(plaidOwnMasks([acct('1111')], { ACCOUNT_MASK_ENABLED: v })).toEqual([]);
  });
});

describe('ownNumberIn', () => {
  it('one 8-digit number ending with an own mask', () => {
    expect(ownNumberIn('FASTER PAYMENT TO 12341111', ['1111'])).toBe('12341111');
    expect(ownNumberIn('TFR 20-00-00 87650042 REF SAVE', ['1111', '0042'])).toBe('87650042');
  });
  it('a stranger\'s number, two numbers, a longer number, or no masks: none', () => {
    expect(ownNumberIn('FASTER PAYMENT TO 12342222', ['1111'])).toBeUndefined();
    expect(ownNumberIn('TO 12341111 FROM 55551111', ['1111'])).toBeUndefined();
    expect(ownNumberIn('CARD 4111111111111111', ['1111'])).toBeUndefined();
    expect(ownNumberIn('FASTER PAYMENT TO 12341111', [])).toBeUndefined();
  });
});

describe('a transfer to an own account number', () => {
  it('is the person\'s own move (not spending)', () => {
    expect(map(out('FASTER PAYMENT TO 12341111'), ['1111']).type).toBe('transfer_own');
  });
  it('without the mask (switch off), the same payment is read as before', () => {
    expect(map(out('FASTER PAYMENT TO 12341111'), []).type).not.toBe('transfer_own');
  });
  it('a stranger\'s account with a different mask is not own', () => {
    expect(map(out('FASTER PAYMENT TO 12342222'), ['1111']).type).not.toBe('transfer_own');
  });
  it('a payment naming a person is never own, whatever the number', () => {
    const t = map(out('FASTER PAYMENT TO 12341111', { counterparties: [{ name: 'Jamie Smith', type: 'person' } as never], payment_meta: { payee: 'JAMIE SMITH', payer: null, reference_number: null, by_order_of: null } as never }), ['1111']);
    expect(t.type).not.toBe('transfer_own');
  });
  it('a card purchase is never own', () => {
    const t = map(out('TESCO 12341111', { personal_finance_category: { primary: 'GENERAL_MERCHANDISE', detailed: 'GENERAL_MERCHANDISE_SUPERSTORES' } as never }), ['1111']);
    expect(t.type).not.toBe('transfer_own');
  });
});
