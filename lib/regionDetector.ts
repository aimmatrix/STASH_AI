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

    // Everywhere the euro is legal tender, in three groups because they change
    // for different reasons. Source: ECB "Our money", checked 2026-09-14.
    const EURO_CODES = new Set([
        // The 21 euro-area members. Croatia adopted the euro in 2023 and
        // Bulgaria in 2026; both used to fall through to GBP.
        'AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE',
        'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
        // Non-EU, by monetary agreement (AD/MC/SM/VA) or unilaterally (ME/XK).
        'AD', 'MC', 'SM', 'VA', 'ME', 'XK',
        // Territories that report their own region code but bank in euro.
        'AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'PM', 'BL', 'MF',
    ]);

    const code: CurrencyCode = regionCode
        ? (MAP[regionCode] ?? (EURO_CODES.has(regionCode) ? 'EUR' : 'GBP'))
        : 'GBP';

    return SUPPORTED_CURRENCIES[code];
};
