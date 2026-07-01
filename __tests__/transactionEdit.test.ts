// Locks the money math for editing a transaction's amount: the wallet must move
// by the DELTA (new − old), never the full new amount. See lib/transactionEdit.

import {
    accountAdjustmentMinorForSignedDelta,
    walletDeltaForAmountEdit,
    walletDeltaForDelete,
} from '../lib/transactionEdit';

// Mock the supabase + wallet deps so importing the module doesn't pull native
// (expo-modules-core) code into the jest environment. (jest.mock is hoisted
// above the import by babel-jest, so ordering here is cosmetic.)
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/wallet', () => ({ getManualWalletBalance: jest.fn() }));

describe('walletDeltaForAmountEdit (amounts are signed: expense negative)', () => {
    test('editing a £5 expense up to £15 takes a FURTHER £10 — not £15', () => {
        // The original £5 was already deducted on insert; only the £10 delta applies.
        expect(walletDeltaForAmountEdit(-5, -15)).toBe(-10);
    });

    test('editing a £15 expense down to £5 refunds £10 to the wallet', () => {
        expect(walletDeltaForAmountEdit(-15, -5)).toBe(10);
    });

    test('an unchanged amount is a no-op', () => {
        expect(walletDeltaForAmountEdit(-5, -5)).toBe(0);
    });

    test('income edits raise the wallet by the delta', () => {
        expect(walletDeltaForAmountEdit(5, 15)).toBe(10);
    });

    test('the worked example: StS £50 / wallet £500, £5 → £15 nets −£10', () => {
        // wallet after £5 expense = 495; editing to £15 should subtract a further
        // £10 → 485 (NOT 480, which would be double-subtracting the full £15).
        const walletAfterFirst = 500 + walletDeltaForAmountEdit(0, -5); // 495
        const walletAfterEdit = walletAfterFirst + walletDeltaForAmountEdit(-5, -15);
        expect(walletAfterFirst).toBe(495);
        expect(walletAfterEdit).toBe(485);
    });

    test('non-finite inputs are safe (0)', () => {
        expect(walletDeltaForAmountEdit(NaN, -5)).toBe(0);
        expect(walletDeltaForAmountEdit(-5, NaN)).toBe(0);
    });
});

describe('walletDeltaForDelete (reverse a transaction on delete)', () => {
    test('deleting a £15 expense adds £15 back to the wallet', () => {
        expect(walletDeltaForDelete(-15)).toBe(15);
    });

    test('deleting £2,100 income removes it from the wallet', () => {
        expect(walletDeltaForDelete(2100)).toBe(-2100);
    });

    test('non-finite input is safe (0)', () => {
        expect(walletDeltaForDelete(NaN)).toBe(0);
    });
});

describe('accountAdjustmentMinorForSignedDelta', () => {
    test('expense increase uses the same positive minor debit as expense insert', () => {
        expect(accountAdjustmentMinorForSignedDelta(walletDeltaForAmountEdit(-5, -15))).toBe(1000);
    });

    test('expense reduction reverses the manual-card balance with a negative minor amount', () => {
        expect(accountAdjustmentMinorForSignedDelta(walletDeltaForAmountEdit(-15, -5))).toBe(-1000);
    });

    test('delete expense reverses the original manual-card debit', () => {
        expect(accountAdjustmentMinorForSignedDelta(walletDeltaForDelete(-15))).toBe(-1500);
    });
});
