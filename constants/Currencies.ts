export const SUPPORTED_CURRENCIES = {
    GBP: {
        code: 'GBP',
        symbol: '£',
        locale: 'en-GB',
        name: 'British Pound',
    },
    EUR: {
        code: 'EUR',
        symbol: '€',
        locale: 'de-DE',
        name: 'Euro',
    },
    USD: {
        code: 'USD',
        symbol: '$',
        locale: 'en-US',
        name: 'US Dollar',
    },
    CAD: {
        code: 'CAD',
        symbol: 'CA$',
        locale: 'en-CA',
        name: 'Canadian Dollar',
    },
    NGN: {
        code: 'NGN',
        symbol: '₦',
        locale: 'en-NG',
        name: 'Nigerian Naira',
    },
    AED: {
        code: 'AED',
        symbol: 'د.إ',
        locale: 'en-AE',
        name: 'UAE Dirham',
    },
    TRY: {
        code: 'TRY',
        symbol: '₺',
        locale: 'tr-TR',
        name: 'Turkish Lira',
    },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;

export const CURRENCY_LIST = Object.values(SUPPORTED_CURRENCIES);

// Bank linking (Yapily) is only available for UK and EU accounts
const BANK_LINK_CURRENCIES = new Set<CurrencyCode>(['GBP', 'EUR']);
export function isBankLinkSupported(code: string): boolean {
    return BANK_LINK_CURRENCIES.has(code as CurrencyCode);
}

// Shared regions list — used in onboarding and profile
export const REGIONS = [
    { label: '🇬🇧  United Kingdom', value: 'United Kingdom', currency: SUPPORTED_CURRENCIES.GBP },
    { label: '🇪🇺  Europe',         value: 'Europe',         currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇺🇸  United States',  value: 'United States',  currency: SUPPORTED_CURRENCIES.USD },
    { label: '🇨🇦  Canada',         value: 'Canada',         currency: SUPPORTED_CURRENCIES.CAD },
    { label: '🇳🇬  Nigeria',        value: 'Nigeria',        currency: SUPPORTED_CURRENCIES.NGN },
    { label: '🇦🇪  UAE',            value: 'UAE',            currency: SUPPORTED_CURRENCIES.AED },
    { label: '🇹🇷  Turkey',         value: 'Turkey',         currency: SUPPORTED_CURRENCIES.TRY },
] as const;

export const formatMoney = (amount: number, currencyCode: CurrencyCode) => {
    const config = SUPPORTED_CURRENCIES[currencyCode];

    if (!config) {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    }

    return new Intl.NumberFormat(config.locale, {
        style: 'currency',
        currency: config.code,
    }).format(amount);
};
