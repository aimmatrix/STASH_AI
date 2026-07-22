// Onboarding v3 "Your cards" step — curated, region-keyed bank lists shown
// before the free-text "Other" fallback. Region is derived from the
// onboarding currency (GBP→GB, USD→US, EUR→EU); anything else gets a short
// generic list. Every region list ends with 'Other' so a user can always
// type a bank name that isn't listed.

export type OnboardingRegion = 'GB' | 'US' | 'EU' | 'GENERIC';

export const ONBOARDING_BANKS: Record<OnboardingRegion, string[]> = {
    GB: [
        'Monzo',
        'Starling',
        'Revolut',
        'Barclays',
        'HSBC',
        'Lloyds',
        'NatWest',
        'Santander',
        'Halifax',
        'Nationwide',
        'Chase UK',
        'Other',
    ],
    US: [
        'Chase',
        'Bank of America',
        'Wells Fargo',
        'Citi',
        'Capital One',
        'Ally',
        'Other',
    ],
    EU: [
        'Revolut',
        'N26',
        'bunq',
        'ING',
        'Deutsche Bank',
        'BNP Paribas',
        'Other',
    ],
    GENERIC: [
        'Revolut',
        'Bank Account',
        'Credit Card',
        'Other',
    ],
};

/** currency_code → region used for the curated bank list (GBP→GB, USD→US, EUR→EU, else generic). */
export function regionForOnboardingCurrency(currencyCode: string | null | undefined): OnboardingRegion {
    switch (currencyCode) {
        case 'GBP': return 'GB';
        case 'USD': return 'US';
        case 'EUR': return 'EU';
        default: return 'GENERIC';
    }
}

/** Curated bank list for a given onboarding currency, region resolved internally. */
export function getBanksForCurrency(currencyCode: string | null | undefined): string[] {
    return ONBOARDING_BANKS[regionForOnboardingCurrency(currencyCode)];
}
