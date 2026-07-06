import { computeParticipantLocalAmounts, round2, roundToCurrency } from '../lib/splitBillConversion';

describe('splitBillConversion', () => {
    describe('round2', () => {
        it('rounds to 2 decimal places', () => {
            expect(round2(10.005)).toBeCloseTo(10.01);
            expect(round2(10.004)).toBeCloseTo(10);
            expect(round2(3.14159)).toBeCloseTo(3.14);
        });
    });

    describe('roundToCurrency', () => {
        it('rounds to 2 decimals for GBP/USD (matches round2)', () => {
            expect(roundToCurrency(10.005, 'GBP')).toBeCloseTo(10.01);
            expect(roundToCurrency(3.14159, 'USD')).toBeCloseTo(3.14);
        });

        it('rounds to 3 decimals for OMR instead of truncating the baisa', () => {
            expect(roundToCurrency(1.5005, 'OMR')).toBeCloseTo(1.501);
            expect(roundToCurrency(1.5, 'OMR')).toBeCloseTo(1.5);
        });
    });

    describe('computeParticipantLocalAmounts', () => {
        it('is the identity at rate 1', () => {
            expect(computeParticipantLocalAmounts(42.5, 1)).toEqual({
                amountOwedLocal: 42.5,
                fxRateLocked: 1,
            });
        });

        it('defaults to rate 1 when no rate is passed (new participant rows)', () => {
            expect(computeParticipantLocalAmounts(15)).toEqual({
                amountOwedLocal: 15,
                fxRateLocked: 1,
            });
        });

        it('applies a non-1 locked rate and rounds to 2 decimals', () => {
            const result = computeParticipantLocalAmounts(10, 1650.4321);
            expect(result.fxRateLocked).toBe(1650.4321);
            expect(result.amountOwedLocal).toBeCloseTo(16504.32);
        });

        it('falls back to rate 1 for an invalid locked rate (0, negative, NaN)', () => {
            expect(computeParticipantLocalAmounts(20, 0)).toEqual({ amountOwedLocal: 20, fxRateLocked: 1 });
            expect(computeParticipantLocalAmounts(20, -5)).toEqual({ amountOwedLocal: 20, fxRateLocked: 1 });
            expect(computeParticipantLocalAmounts(20, NaN)).toEqual({ amountOwedLocal: 20, fxRateLocked: 1 });
        });

        it('treats a non-finite amountOwed as 0', () => {
            expect(computeParticipantLocalAmounts(NaN, 2)).toEqual({ amountOwedLocal: 0, fxRateLocked: 2 });
        });

        it('rounds to 3 decimals when the local currency is OMR (keeps the baisa)', () => {
            const result = computeParticipantLocalAmounts(10, 1.2345, 'OMR');
            expect(result.amountOwedLocal).toBeCloseTo(12.345);
        });

        it('still rounds to 2 decimals when the local currency is GBP (drops the 3rd decimal)', () => {
            const result = computeParticipantLocalAmounts(10, 1.2345, 'GBP');
            expect(result.amountOwedLocal).toBeCloseTo(12.35);
        });
    });
});
