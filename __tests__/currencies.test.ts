import {
    COUNTRIES,
    CURRENCY_LIST,
    SUPPORTED_CURRENCIES,
    formatMoney,
    regionCodeForCurrency,
} from '../constants/Currencies';

describe('Australian dollar support', () => {
    it('is available through the shared currency and country registries', () => {
        expect(SUPPORTED_CURRENCIES.AUD).toEqual({
            code: 'AUD',
            symbol: 'A$',
            locale: 'en-AU',
            name: 'Australian Dollar',
        });
        expect(CURRENCY_LIST).toContain(SUPPORTED_CURRENCIES.AUD);
        expect(COUNTRIES).toContainEqual(expect.objectContaining({
            value: 'Australia',
            code: 'AU',
            currency: SUPPORTED_CURRENCIES.AUD,
        }));
        expect(regionCodeForCurrency('AUD')).toBe('AU');
    });

    it('formats AUD with Australian locale rules', () => {
        expect(formatMoney(1_234.5, 'AUD')).toBe('$1,234.50');
    });
});
