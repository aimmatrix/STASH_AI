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

/** Region-aware currency for UK-specific surfaces (monthly review, strategic audit). */
export function getReviewCurrencyCode(walletCurrency: CurrencyCode, isUk: boolean): CurrencyCode {
    return isUk ? 'GBP' : walletCurrency;
}

// Each supported region has a unique currency, so the chosen currency uniquely
// determines the user's tax jurisdiction. We persist this as profiles.region_code
// (ISO alpha-2, or the 'EU' sentinel for the multi-country Europe region) whenever
// region/currency changes, so the tax card follows the selection and hides when
// the region has no tax model. 'GB' routes to the bespoke UK calculator.
export const CURRENCY_TO_REGION_CODE: Record<CurrencyCode, string> = {
    GBP: 'GB',
    EUR: 'EU',
    USD: 'US',
    CAD: 'CA',
    NGN: 'NG',
    AED: 'AE',
    TRY: 'TR',
};

/** ISO/sentinel region code for a supported currency (null if unknown). */
export function regionCodeForCurrency(code: string | null | undefined): string | null {
    if (!code) return null;
    return CURRENCY_TO_REGION_CODE[code as CurrencyCode] ?? null;
}

// Intl.NumberFormat construction is surprisingly expensive (locale data lookup
// + option parsing). formatMoney is called for every money string in every list
// row, card and chat bubble, so we cache one formatter per (locale, currency)
// and reuse it instead of allocating a fresh formatter on each call.
const _formatterCache = new Map<string, Intl.NumberFormat>();
const getCurrencyFormatter = (locale: string, currency: string): Intl.NumberFormat => {
    const key = `${locale}|${currency}`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, { style: 'currency', currency });
        _formatterCache.set(key, formatter);
    }
    return formatter;
};

export const formatMoney = (amount: number, currencyCode: CurrencyCode) => {
    const config = SUPPORTED_CURRENCIES[currencyCode];

    if (!config) {
        return getCurrencyFormatter('en-US', 'USD').format(amount);
    }

    return getCurrencyFormatter(config.locale, config.code).format(amount);
};
