import { parseMoneyInput } from '../lib/parseMoneyInput';

describe('parseMoneyInput', () => {
    it('parses a plain dot-decimal amount (UK/US)', () => {
        expect(parseMoneyInput('12.50')).toBe(12.5);
        expect(parseMoneyInput('1234.5')).toBe(1234.5);
        expect(parseMoneyInput('100')).toBe(100);
    });

    // The critical regression: EU comma decimal must NOT truncate to 12
    // (raw parseFloat bug) nor inflate to 1250 (comma-strip bug).
    it('parses an EU comma-decimal amount as the same value, not truncated or inflated', () => {
        expect(parseMoneyInput('12,50')).toBe(12.5);
        expect(parseMoneyInput('0,99')).toBe(0.99);
        expect(parseMoneyInput('12,5')).toBe(12.5);
    });

    it('handles both separators by treating the right-most as the decimal mark', () => {
        expect(parseMoneyInput('1.234,56')).toBe(1234.56); // de/fr/es/it/nl
        expect(parseMoneyInput('1,234.56')).toBe(1234.56); // en
        expect(parseMoneyInput('1.000.000,00')).toBe(1000000);
        expect(parseMoneyInput('1,000,000.00')).toBe(1000000);
    });

    it('treats a lone comma with 3+ trailing digits as a thousands separator', () => {
        expect(parseMoneyInput('1,250')).toBe(1250);
        expect(parseMoneyInput('1,000,000')).toBe(1000000);
    });

    it('strips stray currency symbols and whitespace', () => {
        expect(parseMoneyInput('€12,50')).toBe(12.5);
        expect(parseMoneyInput('  £1,234.56 ')).toBe(1234.56);
    });

    it('preserves sign', () => {
        expect(parseMoneyInput('-45,30')).toBe(-45.3);
        expect(parseMoneyInput('-12.50')).toBe(-12.5);
    });

    it('passes through numbers and rejects empty/invalid input with NaN', () => {
        expect(parseMoneyInput(42.5)).toBe(42.5);
        expect(parseMoneyInput('')).toBeNaN();
        expect(parseMoneyInput('   ')).toBeNaN();
        expect(parseMoneyInput('abc')).toBeNaN();
        expect(parseMoneyInput(null)).toBeNaN();
        expect(parseMoneyInput(undefined)).toBeNaN();
        expect(parseMoneyInput(NaN)).toBeNaN();
    });
});
