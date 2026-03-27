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
        locale: 'de-DE', // Or 'fr-FR', 'it-IT' depending on specific EU target
        name: 'Euro',
    },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;

export const CURRENCY_LIST = Object.values(SUPPORTED_CURRENCIES);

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

