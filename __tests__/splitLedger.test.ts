/**
 * Unit tests for split-bill ledger pure helpers (supabase/functions/_shared/splitLedgerPure.ts).
 * Locks completion-rule + external_id dedup behavior against deployed v14 semantics.
 */

import {
    buildSplitTransactions,
    filterTransactionsByDedup,
    isBillFullySettled,
    ocrAmountWithinTolerance,
    participantBlocksBillCompletion,
    transactionDedupKey,
} from '../supabase/functions/_shared/splitLedgerPure';

describe('transactionDedupKey', () => {
    it('joins user_id and external_id with ::', () => {
        expect(transactionDedupKey('u1', 'split:p1:creator')).toBe('u1::split:p1:creator');
    });
});

describe('filterTransactionsByDedup', () => {
    const txns = [
        {
            user_id: 'creator',
            external_id: 'split:p1:creator',
            amount: 10,
            merchant: 'Split: Dinner',
            description: 'from Alice',
            category: 'Split bill',
            type: 'income' as const,
            currency_code: 'GBP',
        },
        {
            user_id: 'payer',
            external_id: 'split:p1:payer',
            amount: -10,
            merchant: 'Split: Dinner',
            description: 'paid back',
            category: 'Split bill',
            type: 'expense' as const,
            currency_code: 'GBP',
        },
    ];

    it('drops txns whose user_id::external_id already exist', () => {
        const filtered = filterTransactionsByDedup(txns, [
            { user_id: 'creator', external_id: 'split:p1:creator' },
        ]);
        expect(filtered).toHaveLength(1);
        expect(filtered[0].user_id).toBe('payer');
    });

    it('returns all txns when nothing exists yet', () => {
        expect(filterTransactionsByDedup(txns, [])).toHaveLength(2);
    });
});

describe('participantBlocksBillCompletion', () => {
    it('excludes is_self rows for owed_to_me', () => {
        expect(participantBlocksBillCompletion('owed_to_me', true)).toBe(false);
        expect(participantBlocksBillCompletion('owed_to_me', false)).toBe(true);
    });

    it('includes is_self rows for i_owe_them', () => {
        expect(participantBlocksBillCompletion('i_owe_them', true)).toBe(true);
    });
});

describe('isBillFullySettled', () => {
    it('completes owed_to_me when non-self participants are paid/declined even if is_self pending', () => {
        const participants = [
            { status: 'paid', is_self: false },
            { status: 'pending', is_self: true },
        ];
        expect(isBillFullySettled(participants, 'owed_to_me')).toBe(true);
    });

    it('does not complete owed_to_me while a non-self participant is still pending', () => {
        const participants = [
            { status: 'paid', is_self: false },
            { status: 'accepted', is_self: false },
            { status: 'pending', is_self: true },
        ];
        expect(isBillFullySettled(participants, 'owed_to_me')).toBe(false);
    });

    it('requires is_self settled for i_owe_them', () => {
        const participants = [
            { status: 'paid', is_self: false },
            { status: 'pending', is_self: true },
        ];
        expect(isBillFullySettled(participants, 'i_owe_them')).toBe(false);
    });
});

describe('buildSplitTransactions', () => {
    const base = {
        participantId: 'p1',
        amountOwed: 25,
        amountOwedLocal: 25,
        participantCurrency: null as string | null,
        billTitle: 'Dinner',
        billCurrency: 'GBP',
        contactName: 'Alice',
        payeeName: null as string | null,
        billCreatorId: 'creator',
        participantUserId: 'payer',
        isSelf: false,
    };

    it('owed_to_me: writes creator income + payer expense', () => {
        const { txns, walletDeltas } = buildSplitTransactions({
            ...base,
            direction: 'owed_to_me',
        });
        expect(txns).toHaveLength(2);
        expect(txns[0]).toMatchObject({
            user_id: 'creator',
            type: 'income',
            external_id: 'split:p1:creator',
            amount: 25,
        });
        expect(txns[1]).toMatchObject({
            user_id: 'payer',
            type: 'expense',
            external_id: 'split:p1:payer',
            amount: -25,
        });
        expect(walletDeltas.get('creator')).toBe(25);
        expect(walletDeltas.get('payer')).toBe(-25);
    });

    it('cross-currency: payer leg uses locked local amount + currency, creditor leg stays bill currency', () => {
        const { txns, walletDeltas } = buildSplitTransactions({
            ...base,
            direction: 'owed_to_me',
            amountOwed: 30,          // GBP
            amountOwedLocal: 14.61,  // OMR, locked at accept
            participantCurrency: 'OMR',
        });
        expect(txns[0]).toMatchObject({
            user_id: 'creator', type: 'income', amount: 30, currency_code: 'GBP',
        });
        expect(txns[1]).toMatchObject({
            user_id: 'payer', type: 'expense', amount: -14.61, currency_code: 'OMR',
        });
        expect(walletDeltas.get('creator')).toBe(30);
        expect(walletDeltas.get('payer')).toBe(-14.61);
    });

    it('owed_to_me: skips ledger for is_self participant', () => {
        const { txns } = buildSplitTransactions({
            ...base,
            direction: 'owed_to_me',
            isSelf: true,
            participantUserId: 'creator',
        });
        expect(txns).toHaveLength(0);
    });

    it('i_owe_them: writes payer expense only', () => {
        const { txns } = buildSplitTransactions({
            ...base,
            direction: 'i_owe_them',
            payeeName: 'Bob',
        });
        expect(txns).toHaveLength(1);
        expect(txns[0]).toMatchObject({
            user_id: 'payer',
            type: 'expense',
            description: 'paid Bob',
        });
    });
});

describe('ocrAmountWithinTolerance', () => {
    it('uses max(0.01, owed * 0.005)', () => {
        expect(ocrAmountWithinTolerance(100, 100)).toBe(true);
        expect(ocrAmountWithinTolerance(100.49, 100)).toBe(true);
        expect(ocrAmountWithinTolerance(100.51, 100)).toBe(false);
        expect(ocrAmountWithinTolerance(10.04, 10)).toBe(true);
        expect(ocrAmountWithinTolerance(10.06, 10)).toBe(false);
    });
});
