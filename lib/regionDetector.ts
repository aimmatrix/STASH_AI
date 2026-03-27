import * as Localization from 'expo-localization';

export const detectDefaultCurrency = () => {
    const regionCode = Localization.getLocales()[0]?.regionCode; // e.g., 'GB', 'FR', 'DE'

    // Mapping logic for UK & EU
    if (regionCode === 'GB') {
        return { code: 'GBP', symbol: '£', locale: 'en-GB' };
    }

    // Default for all other EU/World countries to Euro for now (as per request)
    // We can expand this later if needed
    return { code: 'EUR', symbol: '€', locale: 'fr-FR' };
};
