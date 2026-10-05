import { parseMoneyInput } from '../lib/parseMoneyInput';

// The device's decimal key decides "1,234" for a 3-decimal currency. jest-expo
// does not mock expo-localization (the real module will not load here), so the
// device locale is supplied per test.
const mockGetLocales = jest.fn<{ decimalSeparator?: string | null }[], []>();
jest.mock('expo-localization', () => ({
    getLocales: () => mockGetLocales(),
}));

const deviceDecimalKey = (decimalSeparator: string | null) =>
    mockGetLocales.mockReturnValue([{ decimalSeparator }]);

beforeEach(() => {
    mockGetLocales.mockReset();
    deviceDecimalKey('.');
});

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

// Verbatim copy of parseMoneyInput as it was before the currency argument. It is
// the oracle for "every existing behaviour stays byte-identical".
function legacyParseMoneyInput(raw: string | number | null | undefined): number {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
    if (raw == null) return NaN;
    const trimmed = String(raw).trim();
    if (!trimmed) return NaN;
    const negative = /^-/.test(trimmed);
    let s = trimmed.replace(/[^0-9.,]/g, '');
    if (!s) return NaN;
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma !== -1 && lastDot !== -1) {
        if (lastComma > lastDot) {
            s = s.replace(/\./g, '').replace(',', '.');
        } else {
            s = s.replace(/,/g, '');
        }
    } else if (lastComma !== -1) {
        const parts = s.split(',');
        const looksDecimal = parts.length === 2 && parts[1].length > 0 && parts[1].length <= 2;
        s = looksDecimal ? `${parts[0]}.${parts[1]}` : parts.join('');
    }
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    return negative ? -n : n;
}

describe('parseMoneyInput with a 3-decimal currency (OMR)', () => {
    describe('comma-decimal device (de/fr/es/it/nl/tr)', () => {
        beforeEach(() => deviceDecimalKey(','));

        it('reads a lone comma with exactly 3 digits as the decimal mark', () => {
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1.234);
            expect(parseMoneyInput('0,500', 'OMR')).toBe(0.5);
            expect(parseMoneyInput('12,345', 'OMR')).toBe(12.345);
            expect(parseMoneyInput(',250', 'OMR')).toBe(0.25);
            expect(parseMoneyInput('-1,234', 'OMR')).toBe(-1.234);
            expect(parseMoneyInput('OMR 1,234', 'OMR')).toBe(1.234);
        });

        it('keeps the readings that were already right', () => {
            expect(parseMoneyInput('1,2', 'OMR')).toBe(1.2);
            expect(parseMoneyInput('1,23', 'OMR')).toBe(1.23);
            expect(parseMoneyInput('1.234', 'OMR')).toBe(1.234);
            expect(parseMoneyInput('1.234,567', 'OMR')).toBe(1234.567);
            expect(parseMoneyInput('1,234.567', 'OMR')).toBe(1234.567);
        });

        it('still reads several commas, or 4+ digits after one, as thousands separators', () => {
            expect(parseMoneyInput('1,234,567', 'OMR')).toBe(1234567);
            expect(parseMoneyInput('1,2345', 'OMR')).toBe(12345);
            expect(parseMoneyInput('1,', 'OMR')).toBe(1);
        });

        it('never changes a 2-decimal currency: "1,234" is still 1234', () => {
            for (const code of ['GBP', 'USD', 'EUR', 'AED', 'TRY']) {
                expect(parseMoneyInput('1,234', code)).toBe(1234);
            }
        });

        it('does not change an amount typed with no currency', () => {
            expect(parseMoneyInput('1,234')).toBe(1234);
            expect(parseMoneyInput('1,234', null)).toBe(1234);
            expect(parseMoneyInput('1,234', '')).toBe(1234);
        });
    });

    describe('device whose decimal key is not a comma', () => {
        it('reads "1,234" as one thousand two hundred thirty four rials', () => {
            deviceDecimalKey('.');
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1234);
            expect(parseMoneyInput('1,250', 'OMR')).toBe(1250);
            expect(parseMoneyInput('1,000,000', 'OMR')).toBe(1000000);
            expect(parseMoneyInput('12,5', 'OMR')).toBe(12.5);
        });

        it('treats an Arabic decimal mark or a missing separator as not-a-comma', () => {
            deviceDecimalKey('٫');
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1234);
            deviceDecimalKey(null);
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1234);
        });
    });

    describe('device locale cannot be read', () => {
        it('falls back to the old reading instead of throwing', () => {
            mockGetLocales.mockReturnValue([]);
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1234);
            mockGetLocales.mockImplementation(() => {
                throw new Error('native module unavailable');
            });
            expect(parseMoneyInput('1,234', 'OMR')).toBe(1234);
        });
    });

    it('only looks at the device locale for a 3-decimal currency with a lone 3-digit comma group', () => {
        deviceDecimalKey(',');
        parseMoneyInput('1,234', 'GBP');
        parseMoneyInput('1,234');
        parseMoneyInput('12,50', 'OMR');
        parseMoneyInput('1,234,567', 'OMR');
        parseMoneyInput('1.234,567', 'OMR');
        parseMoneyInput('1234.567', 'OMR');
        parseMoneyInput('abc', 'OMR');
        expect(mockGetLocales).not.toHaveBeenCalled();
        parseMoneyInput('1,234', 'OMR');
        expect(mockGetLocales).toHaveBeenCalledTimes(1);
    });
});

describe('parseMoneyInput stays byte-identical to the one-argument parser', () => {
    // Every string up to 6 characters over the characters that change the
    // result: digits, both separators, a sign, a symbol and a space.
    const ALPHABET = ['0', '1', ',', '.', '-', '£', ' '];
    const corpus: string[] = [''];
    let frontier = [''];
    for (let len = 1; len <= 6; len++) {
        frontier = frontier.flatMap((prefix) => ALPHABET.map((c) => prefix + c));
        for (const raw of frontier) corpus.push(raw);
    }

    const mismatches = (parse: (raw: string) => number, expected: (raw: string) => number) =>
        corpus.filter((raw) => !Object.is(parse(raw), expected(raw)));

    it.each(['GBP', 'AED', ''])('a comma-decimal device and currency %p change nothing', (code) => {
        deviceDecimalKey(',');
        expect(mismatches((raw) => parseMoneyInput(raw, code), legacyParseMoneyInput)).toEqual([]);
        expect(mockGetLocales).not.toHaveBeenCalled();
    });

    it('a comma-decimal device and no currency change nothing', () => {
        deviceDecimalKey(',');
        expect(mismatches((raw) => parseMoneyInput(raw), legacyParseMoneyInput)).toEqual([]);
        expect(mismatches((raw) => parseMoneyInput(raw, null), legacyParseMoneyInput)).toEqual([]);
        expect(mockGetLocales).not.toHaveBeenCalled();
    });

    it('OMR on a device without a comma decimal key changes nothing', () => {
        deviceDecimalKey('.');
        expect(mismatches((raw) => parseMoneyInput(raw, 'OMR'), legacyParseMoneyInput)).toEqual([]);
        mockGetLocales.mockReturnValue([]);
        expect(mismatches((raw) => parseMoneyInput(raw, 'OMR'), legacyParseMoneyInput)).toEqual([]);
    });

    it('OMR on a comma-decimal device differs only for a lone comma followed by exactly 3 digits', () => {
        deviceDecimalKey(',');
        const changed = mismatches((raw) => parseMoneyInput(raw, 'OMR'), legacyParseMoneyInput);
        const isLoneCommaThenThree = (raw: string) =>
            /^[0-9]*,[0-9]{3}$/.test(raw.replace(/[^0-9.,]/g, ''));
        expect(changed.length).toBeGreaterThan(0);
        expect(changed.filter((raw) => !isLoneCommaThenThree(raw))).toEqual([]);
        // ...and every such string moves to the decimal reading.
        const sign = (raw: string) => (/^\s*-/.test(raw) ? -1 : 1);
        const wrong = corpus.filter((raw) => {
            const digits = raw.replace(/[^0-9.,]/g, '');
            return isLoneCommaThenThree(raw)
                && !Object.is(parseMoneyInput(raw, 'OMR'), sign(raw) * parseFloat(digits.replace(',', '.')));
        });
        expect(wrong).toEqual([]);
    });
});
