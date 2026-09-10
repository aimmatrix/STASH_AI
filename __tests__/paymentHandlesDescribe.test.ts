/**
 * __tests__/paymentHandlesDescribe.test.ts
 *
 * Unit coverage for the pure `describePaymentHandle` export of
 * lib/paymentHandles.ts — the one-line "how friends pay you" string used by
 * PayMeCard and, eventually, payment-methods.tsx's saved-method rows.
 *
 * lib/paymentHandles.ts imports supabase (module scope) and lib/splitBill
 * (whose own imports — expo-linking / expo-web-browser / expo-document-picker
 * — explode at load under jest, a known project gotcha). Both are stubbed so
 * importing the module for its pure export never touches real IO.
 */

import { describePaymentHandle } from '../lib/paymentHandles';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/splitBill', () => ({ invoke: jest.fn() }));

describe('describePaymentHandle', () => {
    it('formats a Monzo handle with the @ prefix', () => {
        expect(describePaymentHandle({ kind: 'monzo', label: null, handle: 'ammad', bank_country: null }))
            .toBe('Monzo.me · @ammad');
    });

    it('formats a PayPal handle with no prefix', () => {
        expect(describePaymentHandle({ kind: 'paypal', label: null, handle: 'ammad', bank_country: null }))
            .toBe('PayPal.Me · ammad');
    });

    it('formats a Cash App handle with the $ prefix', () => {
        expect(describePaymentHandle({ kind: 'cashapp', label: null, handle: 'alexc', bank_country: null }))
            .toBe('Cash App · $alexc');
    });

    it('falls back to "Bank transfer · <country>" when there is no custom label', () => {
        expect(describePaymentHandle({ kind: 'bank', label: null, handle: null, bank_country: 'GB' }))
            .toBe('Bank transfer · GB');
    });

    it('prefers a custom label over the generic bank title', () => {
        expect(describePaymentHandle({ kind: 'bank', label: 'Business account', handle: null, bank_country: 'US' }))
            .toBe('Business account · US');
    });
});
