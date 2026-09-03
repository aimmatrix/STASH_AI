import * as Localization from 'expo-localization';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../constants/Currencies';

export const detectDefaultCurrency = () => {
    const regionCode = Localization.getLocales()[0]?.regionCode;

    const MAP: Record<string, CurrencyCode> = {
        GB: 'GBP',
        US: 'USD',
        CA: 'CAD',
        AU: 'AUD',
        NG: 'NGN',
        AE: 'AED',
        TR: 'TRY',
        OM: 'OMR',
        EG: 'EGP',
        GM: 'GMD',
    };

    // EU member states that use the Euro
    const EU_CODES = new Set([
        'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PT', 'IE',
        'FI', 'GR', 'SK', 'SI', 'LU', 'MT', 'EE', 'LV', 'LT', 'CY',
    ]);

    const code: CurrencyCode = regionCode
        ? (MAP[regionCode] ?? (EU_CODES.has(regionCode) ? 'EUR' : 'GBP'))
        : 'GBP';

    return SUPPORTED_CURRENCIES[code];
};
