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

describe('Egyptian pound support', () => {
    it('is available through the shared currency and country registries', () => {
        expect(SUPPORTED_CURRENCIES.EGP).toEqual({
            code: 'EGP',
            symbol: 'E£',
            locale: 'en-EG',
            name: 'Egyptian Pound',
        });
        expect(CURRENCY_LIST).toContain(SUPPORTED_CURRENCIES.EGP);
        expect(COUNTRIES).toContainEqual(expect.objectContaining({
            value: 'Egypt',
            code: 'EG',
            currency: SUPPORTED_CURRENCIES.EGP,
        }));
        expect(regionCodeForCurrency('EGP')).toBe('EG');
    });

    it('formats EGP with 2 decimals', () => {
        expect(formatMoney(1_234.5, 'EGP')).toMatch(/1,234\.50/);
    });
});

describe('Gambian dalasi support', () => {
    it('is available through the shared currency and country registries', () => {
        expect(SUPPORTED_CURRENCIES.GMD).toEqual({
            code: 'GMD',
            symbol: 'D',
            locale: 'en-GM',
            name: 'Gambian Dalasi',
        });
        expect(CURRENCY_LIST).toContain(SUPPORTED_CURRENCIES.GMD);
        expect(COUNTRIES).toContainEqual(expect.objectContaining({
            value: 'Gambia',
            code: 'GM',
            currency: SUPPORTED_CURRENCIES.GMD,
        }));
        expect(regionCodeForCurrency('GMD')).toBe('GM');
    });

    it('formats GMD with 2 decimals', () => {
        expect(formatMoney(1_234.5, 'GMD')).toMatch(/1,234\.50/);
    });
});
