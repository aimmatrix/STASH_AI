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
    AUD: {
        code: 'AUD',
        symbol: 'A$',
        locale: 'en-AU',
        name: 'Australian Dollar',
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
    // Omani Rial is a 3-decimal currency (1 rial = 1000 baisa). formatMoney uses
    // Intl.NumberFormat, which derives the 3 fraction digits from the ISO 4217
    // definition automatically, so it formats correctly regardless of locale —
    // never assume 2 decimals for OMR. Locale mirrors AED's en-* convention so an
    // English-first UI renders Western numerals; the picker symbol is ر.ع.
    OMR: {
        code: 'OMR',
        symbol: 'ر.ع.',
        locale: 'en-OM',
        name: 'Omani Rial',
    },
    // Egyptian Pound. Symbol 'E£' (Latin, not 'ج.م') matches the existing
    // profiles_currency_symbol_check whitelist and keeps the picker LTR-safe.
    EGP: {
        code: 'EGP',
        symbol: 'E£',
        locale: 'en-EG',
        name: 'Egyptian Pound',
    },
    // Gambian Dalasi (2dp, 1 dalasi = 100 bututs). Symbol 'D' is the local
    // convention (e.g. "D1,500").
    GMD: {
        code: 'GMD',
        symbol: 'D',
        locale: 'en-GM',
        name: 'Gambian Dalasi',
    },
} as const;

export type CurrencyCode = keyof typeof SUPPORTED_CURRENCIES;

export const CURRENCY_LIST = Object.values(SUPPORTED_CURRENCIES);

// Bank linking only covers UK and EU accounts — that is the reach of the
// providers actually wired up (TrueLayer, Enable Banking, Plaid, Salt Edge).
const BANK_LINK_CURRENCIES = new Set<CurrencyCode>(['GBP', 'EUR']);
export function isBankLinkSupported(code: string): boolean {
    return BANK_LINK_CURRENCIES.has(code as CurrencyCode);
}

// Shared COUNTRY list — used in onboarding and the profile country picker.
//
// Formerly "REGIONS"; renamed because these are COUNTRIES, not regions. The old
// single "Europe" entry (a region, not a country) is expanded into the eurozone
// countries we model individually, so every option is a real country. Each entry
// carries `code` — the ISO 3166-1 alpha-2 / region code persisted to
// profiles.region_code, which drives the tax jurisdiction. The 6 EU countries all
// use EUR; persisting their specific code (DE/FR/…) gives a country-accurate tax
// card (the legacy 'EU' sentinel still resolves to the Europe picker for existing
// users). REGIONS is kept as a backward-compatible alias.
export const COUNTRIES = [
    { label: '🇬🇧  United Kingdom', value: 'United Kingdom', code: 'GB', currency: SUPPORTED_CURRENCIES.GBP },
    { label: '🇺🇸  United States',  value: 'United States',  code: 'US', currency: SUPPORTED_CURRENCIES.USD },
    { label: '🇨🇦  Canada',         value: 'Canada',         code: 'CA', currency: SUPPORTED_CURRENCIES.CAD },
    { label: '🇦🇺  Australia',      value: 'Australia',      code: 'AU', currency: SUPPORTED_CURRENCIES.AUD },
    { label: '🇩🇪  Germany',        value: 'Germany',        code: 'DE', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇫🇷  France',         value: 'France',         code: 'FR', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇮🇪  Ireland',        value: 'Ireland',        code: 'IE', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇪🇸  Spain',          value: 'Spain',          code: 'ES', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇳🇱  Netherlands',    value: 'Netherlands',    code: 'NL', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇮🇹  Italy',          value: 'Italy',          code: 'IT', currency: SUPPORTED_CURRENCIES.EUR },
    { label: '🇳🇬  Nigeria',        value: 'Nigeria',        code: 'NG', currency: SUPPORTED_CURRENCIES.NGN },
    { label: '🇦🇪  UAE',            value: 'UAE',            code: 'AE', currency: SUPPORTED_CURRENCIES.AED },
    { label: '🇹🇷  Turkey',         value: 'Turkey',         code: 'TR', currency: SUPPORTED_CURRENCIES.TRY },
    { label: '🇴🇲  Oman',           value: 'Oman',           code: 'OM', currency: SUPPORTED_CURRENCIES.OMR },
    { label: '🇪🇬  Egypt',          value: 'Egypt',          code: 'EG', currency: SUPPORTED_CURRENCIES.EGP },
    { label: '🇬🇲  Gambia',         value: 'Gambia',         code: 'GM', currency: SUPPORTED_CURRENCIES.GMD },
] as const;

/** @deprecated Use COUNTRIES — kept as an alias so existing imports keep working. */
export const REGIONS = COUNTRIES;

/** Look up a country entry by its stored display value (profiles.region). */
export function countryByValue(value: string | null | undefined) {
    if (!value) return undefined;
    return COUNTRIES.find((c) => c.value === value);
}

/** Region-aware currency for UK-specific surfaces (monthly review, strategic audit). */
export function getReviewCurrencyCode(walletCurrency: CurrencyCode, isUk: boolean): CurrencyCode {
    // The UK pin only holds while the wallet itself is GBP. A UK-region user who
    // explicitly switched their wallet to another currency must see the review in
    // that currency — pinning to GBP here rendered £ next to converted numbers.
    return isUk && walletCurrency === 'GBP' ? 'GBP' : walletCurrency;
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
    AUD: 'AU',
    NGN: 'NG',
    AED: 'AE',
    TRY: 'TR',
    OMR: 'OM',
    EGP: 'EG',
    GMD: 'GM',
};

/** ISO/sentinel region code for a supported currency (null if unknown). */
export function regionCodeForCurrency(code: string | null | undefined): string | null {
    if (!code) return null;
    return CURRENCY_TO_REGION_CODE[code as CurrencyCode] ?? null;
}

// Decimal places for a currency's minor unit (ISO 4217). Every supported currency
// uses 2 except the Omani Rial (OMR), which uses 3 (1 rial = 1000 baisa). Pass this
// to any formatter that caps fraction digits so OMR is not silently truncated to 2 —
// and setting it explicitly also avoids depending on the JS engine's ICU data to
// infer the 3-decimal default at runtime (relevant on React Native / Hermes).
export const currencyFractionDigits = (code: string): number => (code === 'OMR' ? 3 : 2);

// Multiplier between a currency's major unit and its minor unit (e.g. pounds→
// pence is x100, rials→baisa is x1000). Derived from currencyFractionDigits
// so every major/minor conversion site can stay currency-aware instead of
// hardcoding 100 — the bug that silently mis-scaled OMR by 10x.
export const currencyMinorUnitFactor = (code: string): number => 10 ** currencyFractionDigits(code);

// Major → minor units for a bank_accounts row: the p_amount_minor the account
// balance RPCs (apply_transaction_to_account / add_income_to_account) expect.
// balance_minor is held in the ACCOUNT's own currency, so pass the account's
// currency, not the user's display currency. An unknown or blank code scales
// by x100, the factor every call site hardcoded before OMR was handled, so
// 2-decimal currencies are unchanged. Case-insensitive (the DB column is not
// guaranteed upper-case; pay_debt_from_source upper()s it too). The caller
// keeps its own sign handling: both RPCs reject non-positive amounts.
export const toAccountMinor = (major: number, accountCurrency?: string | null): number => {
    const code = typeof accountCurrency === 'string' ? accountCurrency.trim().toUpperCase() : '';
    return Math.round(major * currencyMinorUnitFactor(code));
};

// Round to a currency's minor unit, guarding against float noise (same rationale
// as lib/tax/regions/engine.ts roundToScale): every supported currency uses 2dp
// except OMR (3dp / baisa), so for 2dp currencies this is identical to the old
// Math.round((v + EPSILON) * 100) / 100 "round2" pattern — it only changes
// behavior for OMR, where the third decimal (baisa) would otherwise be truncated.
export const roundMoney = (n: number, code: string): number => {
    const f = currencyMinorUnitFactor(code);
    return Math.round((n + Number.EPSILON) * f) / f;
};

// Intl.NumberFormat construction is surprisingly expensive (locale data lookup
// + option parsing). formatMoney is called for every money string in every list
// row, card and chat bubble, so we cache one formatter per (locale, currency)
// and reuse it instead of allocating a fresh formatter on each call.
const _formatterCache = new Map<string, Intl.NumberFormat>();
const getCurrencyFormatter = (locale: string, currency: string): Intl.NumberFormat => {
    const key = `${locale}|${currency}`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        // Set fraction digits explicitly (per ISO 4217 minor unit) so OMR renders
        // its 3 decimals regardless of the engine's ICU data. Pure function of
        // currency, so the (locale, currency) cache key stays correct.
        const digits = currencyFractionDigits(currency);
        formatter = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency,
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
        });
        _formatterCache.set(key, formatter);
    }
    return formatter;
};

export const formatMoney = (amount: number, currencyCode: CurrencyCode) => {
    // Guard against non-finite input (NaN/Infinity) so no caller can render "£NaN".
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const config = SUPPORTED_CURRENCIES[currencyCode];

    if (!config) {
        return getCurrencyFormatter('en-US', 'USD').format(safeAmount);
    }

    return getCurrencyFormatter(config.locale, config.code).format(safeAmount);
};

/**
 * Format an amount with no minor units — "£390", not "£390.00".
 *
 * Only for round numbers the app itself proposes (a suggested spending cap, a
 * target). Never for a real balance or transaction: dropping the pence there
 * would misstate the figure.
 */
export const formatMoneyWhole = (amount: number, currencyCode: CurrencyCode) => {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const config = SUPPORTED_CURRENCIES[currencyCode];
    const locale = config?.locale ?? 'en-US';
    const code = config?.code ?? 'USD';
    const key = `${locale}|${code}|whole`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        formatter = new Intl.NumberFormat(locale, {
            style: 'currency',
            currency: code,
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        });
        _formatterCache.set(key, formatter);
    }
    return formatter.format(safeAmount);
};

/**
 * Format an amount in an arbitrary ISO 4217 code — including storefront
 * currencies outside SUPPORTED_CURRENCIES (App Store-priced rows like Stash
 * Pro can be billed in any storefront currency). Falls back to a generic
 * Intl formatter, then to "<amount> CODE" if the engine rejects the code.
 */
/** Whole-unit variant of formatMoneyAnyCurrency for the 76pt Lock Screen
 *  ring: no minor units at all ("£12", "OMR 12"). Callers TRUNCATE before
 *  passing — this only formats. */
export const formatMoneyWholeAnyCurrency = (amount: number, code: string) => {
    const safeAmount = Number.isFinite(amount) ? Math.trunc(amount) : 0;
    const normalized = (code || '').toUpperCase();
    const config = SUPPORTED_CURRENCIES[normalized as CurrencyCode];
    const locale = config ? config.locale : 'en';
    const key = `${locale}|${normalized}|whole`;
    let formatter = _formatterCache.get(key);
    if (!formatter) {
        try {
            formatter = new Intl.NumberFormat(locale, {
                style: 'currency',
                currency: normalized,
                minimumFractionDigits: 0,
                maximumFractionDigits: 0,
            });
        } catch {
            return `${safeAmount} ${normalized}`;
        }
        _formatterCache.set(key, formatter);
    }
    return formatter.format(safeAmount);
};

export const formatMoneyAnyCurrency = (amount: number, code: string) => {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const normalized = (code || '').toUpperCase();
    const config = SUPPORTED_CURRENCIES[normalized as CurrencyCode];
    if (config) return getCurrencyFormatter(config.locale, config.code).format(safeAmount);
    try {
        return getCurrencyFormatter('en', normalized).format(safeAmount);
    } catch {
        return `${safeAmount.toFixed(2)} ${normalized}`;
    }
};
