/**
 * __tests__/ebTransactionImport.test.ts
 *
 * Regression coverage for the PURE Enable Banking → transactions mapping
 * (supabase/functions/_shared/ebTransactionImport.ts). That module is
 * dependency-free precisely so it can be exercised from this jest suite without
 * the Deno edge runtime (the sibling enableBankingClient.ts reads Deno.env at
 * module top and must NOT be imported here). These tests lock the money-critical
 * invariants: correct sign, exact currency scaling, stable dedupe keys, and the
 * PDNG/internal-transfer skips.
 */

import {
    ebAmountMajor,
    ebDescription,
    ebMerchant,
    deriveEbExternalId,
    guessEbCategory,
    mapEbTransactionToRow,
    type EbTxnInput,
} from '../supabase/functions/_shared/ebTransactionImport';

function txn(overrides: Partial<EbTxnInput> = {}): EbTxnInput {
    return {
        transaction_amount: { currency: 'GBP', amount: '10.00' },
        credit_debit_indicator: 'DBIT',
        status: 'BOOK',
        booking_date: '2026-07-01',
        ...overrides,
    };
}

describe('ebAmountMajor — sign + currency-aware scaling', () => {
    it('DBIT yields a negative major amount', () => {
        expect(ebAmountMajor('10.00', 'GBP', 'DBIT')).toBe(-10);
    });

    it('CRDT yields a positive major amount', () => {
        expect(ebAmountMajor('10.00', 'GBP', 'CRDT')).toBe(10);
    });

    it('default 2-decimal currency parses exactly (no float drift)', () => {
        expect(ebAmountMajor('61.55', 'GBP', 'CRDT')).toBe(61.55);
    });

    it('3-decimal currency (BHD) scales by 10^3 exactly', () => {
        expect(ebAmountMajor('1.234', 'BHD', 'CRDT')).toBe(1.234);
        expect(ebAmountMajor('1.234', 'BHD', 'DBIT')).toBe(-1.234);
    });

    it('0-decimal currency (JPY) is not divided', () => {
        expect(ebAmountMajor('1000', 'JPY', 'CRDT')).toBe(1000);
        expect(ebAmountMajor('1000', 'JPY', 'DBIT')).toBe(-1000);
    });

    it('unparseable amounts return null', () => {
        expect(ebAmountMajor('abc', 'GBP', 'DBIT')).toBeNull();
        expect(ebAmountMajor('', 'GBP', 'DBIT')).toBeNull();
        expect(ebAmountMajor('1.2.3', 'GBP', 'DBIT')).toBeNull();
        // @ts-expect-error — guard against a null slipping through at runtime.
        expect(ebAmountMajor(null, 'GBP', 'DBIT')).toBeNull();
    });
});

describe('deriveEbExternalId — stable + collision-resistant', () => {
    it('uses entry_reference when present', () => {
        expect(deriveEbExternalId('acc1', txn({ entry_reference: 'REF1' }))).toBe('eb_acc1_REF1');
    });

    it('is stable across calls for identical fields when entry_reference is absent', () => {
        const t = txn({ booking_date: '2026-07-01', creditor: { name: 'Tesco' } });
        const a = deriveEbExternalId('acc1', t);
        const b = deriveEbExternalId('acc1', t);
        expect(a).toBe(b);
        expect(a.startsWith('eb_acc1_h')).toBe(true);
    });

    it('differs when a material field differs', () => {
        const base = txn({ creditor: { name: 'Tesco' } });
        const other = txn({ creditor: { name: 'Tesco' }, transaction_amount: { currency: 'GBP', amount: '20.00' } });
        expect(deriveEbExternalId('acc1', base)).not.toBe(deriveEbExternalId('acc1', other));
    });

    it('hashed id differs from a reference id for the same account', () => {
        const withRef = deriveEbExternalId('acc1', txn({ entry_reference: 'REF1' }));
        const noRef = deriveEbExternalId('acc1', txn({}));
        expect(withRef).not.toBe(noRef);
    });

    it('treats a blank/whitespace entry_reference as absent (falls back to hash)', () => {
        const id = deriveEbExternalId('acc1', txn({ entry_reference: '   ' }));
        expect(id.startsWith('eb_acc1_h')).toBe(true);
    });
});

describe('ebMerchant — precedence + non-empty fallback', () => {
    it('DBIT uses the creditor name (money out → to creditor)', () => {
        expect(ebMerchant(txn({ credit_debit_indicator: 'DBIT', creditor: { name: 'Tesco' } }))).toBe('Tesco');
    });

    it('CRDT uses the debtor name (money in → from debtor)', () => {
        expect(ebMerchant(txn({ credit_debit_indicator: 'CRDT', debtor: { name: 'Employer Ltd' } }))).toBe('Employer Ltd');
    });

    it('falls back to the first non-empty remittance line', () => {
        expect(ebMerchant(txn({
            credit_debit_indicator: 'DBIT',
            creditor: null,
            remittance_information: ['', '  ', 'CARD PURCHASE 123'],
        }))).toBe('CARD PURCHASE 123');
    });

    it('falls back to a constant when nothing usable is present', () => {
        expect(ebMerchant(txn({ credit_debit_indicator: 'DBIT', creditor: null, remittance_information: [] }))).toBe('Bank transaction');
    });
});

describe('ebDescription', () => {
    it('joins remittance lines with a space', () => {
        expect(ebDescription(txn({ remittance_information: ['Line one', 'Line two'] }))).toBe('Line one Line two');
    });

    it('returns null when no remittance information exists', () => {
        expect(ebDescription(txn({ remittance_information: [] }))).toBeNull();
        expect(ebDescription(txn({}))).toBeNull();
    });
});

describe('guessEbCategory — mirrors MERCHANT_RULES', () => {
    it('hits a canonical category on a keyword match', () => {
        expect(guessEbCategory('Tesco Superstore', null)).toBe('Food');
        expect(guessEbCategory('TFL TRAVEL', null)).toBe('Transport');
        expect(guessEbCategory('Spotify', null)).toBe('Subscriptions');
    });

    it('returns null on no match (AI + DB rules take over)', () => {
        expect(guessEbCategory('Some Local Shop XYZ', null)).toBeNull();
    });

    it('word-bounds short Transport tokens (netflix must not match tfl, business must not match bus)', () => {
        expect(guessEbCategory('Netflix', null)).toBe('Subscriptions');
        expect(guessEbCategory('Acme Business Services', null)).toBeNull();
        expect(guessEbCategory('Madrid Metro', null)).toBe('Transport');
    });
});

describe('mapEbTransactionToRow', () => {
    const base = {
        userId: 'user-1',
        bankAccountId: 'ba-1',
        accountUid: 'acc1',
        ownAccountNames: [] as string[],
    };

    it('maps a booked DBIT to a negative expense row', () => {
        const row = mapEbTransactionToRow({
            ...base,
            txn: txn({ credit_debit_indicator: 'DBIT', creditor: { name: 'Tesco' }, transaction_amount: { currency: 'GBP', amount: '12.50' } }),
        });
        expect(row).not.toBeNull();
        expect(row!.amount).toBe(-12.5);
        expect(row!.type).toBe('expense');
        expect(row!.currency_code).toBe('GBP');
        expect(row!.merchant).toBe('Tesco');
        expect(row!.category).toBe('Food');
        expect(row!.is_verified).toBe(true);
        expect(row!.created_at).toBe('2026-07-01T00:00:00.000Z');
    });

    it('maps a booked CRDT to a positive income row', () => {
        const row = mapEbTransactionToRow({
            ...base,
            txn: txn({ credit_debit_indicator: 'CRDT', debtor: { name: 'Employer Ltd' }, transaction_amount: { currency: 'GBP', amount: '2000.00' } }),
        });
        expect(row!.amount).toBe(2000);
        expect(row!.type).toBe('income');
    });

    it('returns null for a pending (PDNG) transaction', () => {
        expect(mapEbTransactionToRow({ ...base, txn: txn({ status: 'PDNG' }) })).toBeNull();
    });

    it('returns null for an unparseable amount', () => {
        expect(mapEbTransactionToRow({
            ...base,
            txn: txn({ transaction_amount: { currency: 'GBP', amount: 'not-a-number' } }),
        })).toBeNull();
    });

    it('returns null when there is no usable date', () => {
        expect(mapEbTransactionToRow({
            ...base,
            txn: txn({ booking_date: undefined, value_date: undefined }),
        })).toBeNull();
    });

    it('falls back to value_date when booking_date is absent', () => {
        const row = mapEbTransactionToRow({
            ...base,
            txn: txn({ booking_date: undefined, value_date: '2026-06-15' }),
        });
        expect(row!.created_at).toBe('2026-06-15T00:00:00.000Z');
    });

    it('classifies a transfer to the user\'s own account as Manual Stash', () => {
        const row = mapEbTransactionToRow({
            ...base,
            ownAccountNames: ['Savings Pot'],
            txn: txn({ credit_debit_indicator: 'DBIT', creditor: { name: 'savings pot' } }),
        });
        // Case-insensitive match → internal transfer category, type unchanged.
        expect(row!.category).toBe('Manual Stash');
        expect(row!.type).toBe('expense');
    });
});
