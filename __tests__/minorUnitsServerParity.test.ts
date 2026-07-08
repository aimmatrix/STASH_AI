/**
 * minorUnitsServerParity.test.ts
 *
 * supabase/functions/_shared/minorUnits.ts is a PURE module (no Deno globals, no
 * imports), so unlike the Deno-only edge functions it can be imported straight
 * into jest. It is consumed by supabase/functions/truelayer-sync (major→minor
 * balance scaling) and supabase/functions/net-worth (cross-currency conversion
 * into the profile currency). This suite locks the two invariants those
 * functions depend on:
 *
 *   1. minorUnitFactor: 2-decimal currencies scale by 100 (byte-identical to the
 *      old hardcoded `* 100`); 3-decimal by 1000; 0-decimal by 1.
 *   2. convertMinor: routing through major units keeps different digit counts
 *      correct, and same-currency @ rate 1 is an exact identity.
 *
 * If these assertions change, the edge-function behavior changes with them.
 */

import { minorUnitFactor, convertMinor } from '../supabase/functions/_shared/minorUnits';

describe('minorUnitFactor — documented ISO 4217 minor units', () => {
    test('2-decimal currencies (and unknowns) scale by 100', () => {
        for (const code of ['GBP', 'EUR', 'USD', 'CAD', 'NGN', 'AED', 'TRY', 'ZZZ', '']) {
            expect(minorUnitFactor(code)).toBe(100);
        }
    });

    test('3-decimal currencies scale by 1000', () => {
        for (const code of ['OMR', 'BHD', 'KWD', 'JOD', 'TND']) {
            expect(minorUnitFactor(code)).toBe(1000);
        }
    });

    test('0-decimal currencies scale by 1', () => {
        for (const code of ['JPY', 'KRW', 'VND']) {
            expect(minorUnitFactor(code)).toBe(1);
        }
    });

    test('case-insensitive + whitespace tolerant; null/undefined default to 100', () => {
        expect(minorUnitFactor('omr')).toBe(1000);
        expect(minorUnitFactor('  GBP ')).toBe(100);
        expect(minorUnitFactor(null)).toBe(100);
        expect(minorUnitFactor(undefined)).toBe(100);
    });
});

describe('convertMinor — cross-currency minor-unit conversion via major units', () => {
    test('same 2-decimal currency @ rate 1 is an exact identity', () => {
        // The regression bar: single-currency users must be unchanged.
        expect(convertMinor(1234, 'GBP', 'GBP', 1)).toBe(1234);
        expect(convertMinor(0, 'GBP', 'GBP', 1)).toBe(0);
        expect(convertMinor(99, 'USD', 'USD', 1)).toBe(99);
    });

    test('same 3-decimal currency @ rate 1 is an exact identity', () => {
        expect(convertMinor(23500, 'OMR', 'OMR', 1)).toBe(23500);
    });

    test('2dp → 3dp (GBP → OMR) routes through major units', () => {
        // 5000 pence = £50.00; @ 0.47 OMR/GBP = 23.5 OMR = 23500 baisa.
        expect(convertMinor(5000, 'GBP', 'OMR', 0.47)).toBe(23500);
    });

    test('3dp → 2dp (OMR → GBP) routes through major units', () => {
        // 23500 baisa = 23.5 OMR; @ 2 GBP/OMR = £47.00 = 4700 pence.
        expect(convertMinor(23500, 'OMR', 'GBP', 2)).toBe(4700);
    });

    test('0dp → 2dp (JPY → GBP) routes through major units', () => {
        // 1000 JPY (0dp, factor 1); @ 0.005 GBP/JPY = £5.00 = 500 pence.
        expect(convertMinor(1000, 'JPY', 'GBP', 0.005)).toBe(500);
    });

    test('rounds converted minor to the nearest integer', () => {
        // 1234 pence = £12.34; @ 1.1 = 13.574 → 1357 pence (13.574 * 100 = 1357.4).
        expect(convertMinor(1234, 'GBP', 'USD', 1.1)).toBe(1357);
    });
});
