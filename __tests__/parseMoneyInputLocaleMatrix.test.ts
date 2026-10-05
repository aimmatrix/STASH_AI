/**
 * parseMoneyInput x device locale x currency.
 *
 * The device's decimal key decides how "1,234" reads for a 3-decimal currency
 * (OMR). This pins, for every locale/currency pair below, exactly what each
 * input parses to. The GBP / EUR / JPY columns are the values the one-argument
 * parser has always returned (golden: written against the pre-currency parser
 * first); the OMR column differs from them ONLY for "1,234" and "0,001" on a
 * comma-decimal device.
 */

const mockGetLocales = jest.fn<{ decimalSeparator?: string | null }[], []>();
jest.mock('expo-localization', () => ({ getLocales: () => mockGetLocales() }));

import { parseMoneyInput } from '../lib/parseMoneyInput';

// What expo-localization reports as the decimal mark for each device locale.
const LOCALES: Record<string, string> = {
    'en-GB': '.',
    'de-DE': ',',
    'fr-FR': ',',
    'es-ES': ',',
    'it-IT': ',',
    'nl-NL': ',',
    'tr-TR': ',',
    'ar-OM': '٫', // Arabic decimal separator
    'ar-OM (latin digits)': '.',
};
const COMMA_DECIMAL = ['de-DE', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL', 'tr-TR'];
const NOT_COMMA = ['en-GB', 'ar-OM', 'ar-OM (latin digits)'];

const INPUTS = ['1.234', '1,234', '1.234,56', '1,234.56', '12,5', '12.5', '0,001'] as const;
type Input = (typeof INPUTS)[number];

// The one-argument parser's results, for every input. These are what a 2-decimal
// (GBP, EUR) or 0-decimal (JPY) currency returns on EVERY locale.
const GOLDEN: Record<Input, number> = {
    '1.234': 1.234,
    '1,234': 1234,
    '1.234,56': 1234.56,
    '1,234.56': 1234.56,
    '12,5': 12.5,
    '12.5': 12.5,
    '0,001': 1,
};
// OMR on a device whose decimal key is a comma: a lone comma + exactly 3 digits is a decimal mark.
const OMR_COMMA_DEVICE: Record<Input, number> = { ...GOLDEN, '1,234': 1.234, '0,001': 0.001 };

describe('parseMoneyInput locale x currency matrix', () => {
    for (const [locale, decimalSeparator] of Object.entries(LOCALES)) {
        describe(`device ${locale}`, () => {
            beforeEach(() => {
                mockGetLocales.mockReset();
                mockGetLocales.mockReturnValue([{ decimalSeparator }]);
            });

            for (const currency of ['GBP', 'EUR', 'JPY']) {
                it.each(INPUTS)(`${currency} "%s" is unchanged`, (raw) => {
                    expect(parseMoneyInput(raw, currency)).toBe(GOLDEN[raw]);
                });
            }

            const omrExpected = COMMA_DECIMAL.includes(locale) ? OMR_COMMA_DEVICE : GOLDEN;
            it.each(INPUTS)(`OMR "%s"`, (raw) => {
                expect(parseMoneyInput(raw, 'OMR')).toBe(omrExpected[raw]);
            });

            it.each(INPUTS)('no currency "%s" is unchanged', (raw) => {
                expect(parseMoneyInput(raw)).toBe(GOLDEN[raw]);
            });
        });
    }

    it('lists every locale in exactly one bucket', () => {
        expect([...COMMA_DECIMAL, ...NOT_COMMA].sort()).toEqual(Object.keys(LOCALES).sort());
    });
});
