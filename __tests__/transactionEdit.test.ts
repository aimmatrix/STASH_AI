// Locks the money math for editing a transaction's amount: the wallet must move
// by the DELTA (new − old), never the full new amount. See lib/transactionEdit.

import {
    accountDeltaRpcForSignedDelta,
    mergeEditedDate,
    signedAmountForMagnitudeEdit,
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

describe('accountDeltaRpcForSignedDelta (direction = RPC choice, minors always positive)', () => {
    // BOTH account RPCs raise 'Amount must be greater than zero' on non-positive
    // minors — the previous contract (negative minor to apply_transaction_to_account
    // for reversals) threw server-side, so delete/reduce silently never adjusted
    // the card. Reversals must route to add_income_to_account instead.

    test('expense increase debits via apply_transaction_to_account (positive minor)', () => {
        expect(accountDeltaRpcForSignedDelta(walletDeltaForAmountEdit(-5, -15)))
            .toEqual({ rpc: 'apply_transaction_to_account', amountMinor: 1000 });
    });

    test('expense reduction credits back via add_income_to_account (positive minor)', () => {
        expect(accountDeltaRpcForSignedDelta(walletDeltaForAmountEdit(-15, -5)))
            .toEqual({ rpc: 'add_income_to_account', amountMinor: 1000 });
    });

    test('delete expense credits the original debit back via add_income_to_account', () => {
        expect(accountDeltaRpcForSignedDelta(walletDeltaForDelete(-15)))
            .toEqual({ rpc: 'add_income_to_account', amountMinor: 1500 });
    });

    test('delete income debits via apply_transaction_to_account', () => {
        expect(accountDeltaRpcForSignedDelta(walletDeltaForDelete(2100)))
            .toEqual({ rpc: 'apply_transaction_to_account', amountMinor: 210000 });
    });

    test('zero and non-finite deltas route nowhere', () => {
        expect(accountDeltaRpcForSignedDelta(0)).toBeNull();
        expect(accountDeltaRpcForSignedDelta(NaN)).toBeNull();
        expect(accountDeltaRpcForSignedDelta(0.001)).toBeNull(); // rounds to 0 minor
    });
});

// Regression: the review queue's amount field is magnitude-only (seeded from
// Math.abs), and it used to force every saved edit negative. That flipped income
// rows into expenses AND double-moved the wallet by (new − old) = −2×amount.
describe('signedAmountForMagnitudeEdit (review-queue magnitude-only edits)', () => {
    test('income row keeps its positive sign — a £2,000 salary stays +2000', () => {
        expect(signedAmountForMagnitudeEdit({
            parsedMagnitude: 2000,
            currentSignedAmount: 2000,
            type: 'income',
        })).toBe(2000);
    });

    test('the old force-negative behaviour would have moved the wallet by −2x', () => {
        // Locks the actual bug: +2000 -> -2000 is a -4000 delta.
        const buggy = -Math.abs(2000);
        expect(walletDeltaForAmountEdit(2000, buggy)).toBe(-4000);
        // The fix keeps the delta at zero for an untouched income row.
        const fixed = signedAmountForMagnitudeEdit({
            parsedMagnitude: 2000,
            currentSignedAmount: 2000,
            type: 'income',
        });
        expect(walletDeltaForAmountEdit(2000, fixed)).toBe(0);
    });

    test('expense row stays negative', () => {
        expect(signedAmountForMagnitudeEdit({
            parsedMagnitude: 10,
            currentSignedAmount: -10,
            type: 'expense',
        })).toBe(-10);
    });

    test('editing an expense magnitude up keeps it negative', () => {
        expect(signedAmountForMagnitudeEdit({
            parsedMagnitude: 15,
            currentSignedAmount: -5,
            type: 'expense',
        })).toBe(-15);
    });

    test('type wins over a mis-signed stored amount', () => {
        expect(signedAmountForMagnitudeEdit({
            parsedMagnitude: 50,
            currentSignedAmount: -50,
            type: 'income',
        })).toBe(50);
    });

    test('falls back to the current sign when type is missing', () => {
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: 30, currentSignedAmount: 30 })).toBe(30);
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: 30, currentSignedAmount: -30 })).toBe(-30);
    });

    test('a transfer row falls back to the amount sign, never to forced-negative', () => {
        expect(signedAmountForMagnitudeEdit({
            parsedMagnitude: 75,
            currentSignedAmount: 75,
            type: 'transfer',
        })).toBe(75);
    });

    test('blank / NaN / zero / negative input is a no-op, not a sign flip', () => {
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: NaN, currentSignedAmount: 2000, type: 'income' })).toBe(2000);
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: 0, currentSignedAmount: 2000, type: 'income' })).toBe(2000);
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: -5, currentSignedAmount: -10, type: 'expense' })).toBe(-10);
        expect(signedAmountForMagnitudeEdit({ parsedMagnitude: Infinity, currentSignedAmount: -10 })).toBe(-10);
    });
});

describe('mergeEditedDate (date edits keep time-of-day, never touch recorded_at)', () => {
    test('moves the day while preserving the original time-of-day', () => {
        const original = new Date(2026, 7, 24, 18, 45, 30).toISOString();
        const merged = new Date(mergeEditedDate(original, new Date(2026, 7, 22)));
        expect(merged.getFullYear()).toBe(2026);
        expect(merged.getMonth()).toBe(7);
        expect(merged.getDate()).toBe(22);
        expect(merged.getHours()).toBe(18);
        expect(merged.getMinutes()).toBe(45);
        expect(merged.getSeconds()).toBe(30);
    });

    test('falls back to local noon when the original timestamp is junk', () => {
        const merged = new Date(mergeEditedDate('garbage', new Date(2026, 0, 15)));
        expect(merged.getFullYear()).toBe(2026);
        expect(merged.getMonth()).toBe(0);
        expect(merged.getDate()).toBe(15);
        expect(merged.getHours()).toBe(12);
    });

    test('falls back to local noon when the original is missing', () => {
        const merged = new Date(mergeEditedDate(null, new Date(2026, 5, 1)));
        expect(merged.getDate()).toBe(1);
        expect(merged.getHours()).toBe(12);
    });

    test('returns a valid ISO string', () => {
        const iso = mergeEditedDate(new Date(2026, 7, 24, 9, 0).toISOString(), new Date(2026, 7, 20));
        expect(Number.isNaN(new Date(iso).getTime())).toBe(false);
        expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
});
