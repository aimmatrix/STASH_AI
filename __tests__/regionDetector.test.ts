// regionDetector picks the currency onboarding starts in, from the device
// region. Croatia and Bulgaria silently fell through to GBP until 2026-09-14,
// so the euro-area table is asserted member by member to keep it honest.
const mockLocalization: { regionCode: string | undefined } = { regionCode: 'GB' };

jest.mock('expo-localization', () => ({
    getLocales: () => [{ regionCode: mockLocalization.regionCode }],
}));

import { SUPPORTED_CURRENCIES } from '../constants/Currencies';
import { detectDefaultCurrency } from '../lib/regionDetector';

const detectFrom = (regionCode: string | undefined) => {
    mockLocalization.regionCode = regionCode;
    return detectDefaultCurrency();
};

// The 21 euro-area members. Source: ECB "Our money", checked 2026-09-14.
const EURO_AREA = [
    'AT', 'BE', 'BG', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE',
    'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
];

describe('detectDefaultCurrency', () => {
    it('maps each explicitly supported region to its own currency', () => {
        expect(detectFrom('GB').code).toBe('GBP');
        expect(detectFrom('US').code).toBe('USD');
        expect(detectFrom('CA').code).toBe('CAD');
        expect(detectFrom('AU').code).toBe('AUD');
        expect(detectFrom('NG').code).toBe('NGN');
        expect(detectFrom('AE').code).toBe('AED');
        expect(detectFrom('TR').code).toBe('TRY');
        expect(detectFrom('OM').code).toBe('OMR');
        expect(detectFrom('EG').code).toBe('EGP');
        expect(detectFrom('GM').code).toBe('GMD');
    });

    it.each(EURO_AREA)('gives a student in %s euros, not pounds', (region) => {
        expect(detectFrom(region).code).toBe('EUR');
    });

    // The two that regressed. Kept separate from the table so a future edit
    // that trims EURO_AREA still fails here.
    it('covers the late euro adopters Croatia (2023) and Bulgaria (2026)', () => {
        expect(detectFrom('HR').code).toBe('EUR');
        expect(detectFrom('BG').code).toBe('EUR');
    });

    it('covers euro users outside the EU', () => {
        for (const region of ['AD', 'MC', 'SM', 'VA', 'ME', 'XK']) {
            expect(detectFrom(region).code).toBe('EUR');
        }
    });

    it('covers euro territories that report their own region code', () => {
        for (const region of ['AX', 'GF', 'GP', 'MQ', 'RE', 'YT', 'PM', 'BL', 'MF']) {
            expect(detectFrom(region).code).toBe('EUR');
        }
    });

    // EU membership is not euro membership. These six keep their own currency,
    // which the app does not support, so GBP is the deliberate fallback.
    it('does not give euros to EU members that kept their currency', () => {
        for (const region of ['CZ', 'DK', 'HU', 'PL', 'RO', 'SE']) {
            expect(detectFrom(region).code).toBe('GBP');
        }
    });

    it('falls back to GBP for an unsupported or missing region', () => {
        expect(detectFrom('JP').code).toBe('GBP');
        expect(detectFrom('IN').code).toBe('GBP');
        expect(detectFrom(undefined).code).toBe('GBP');
    });

    it('only ever returns a currency the app supports', () => {
        for (const region of [...EURO_AREA, 'GB', 'US', 'XK', 'JP', 'ZZ']) {
            const currency = detectFrom(region);
            expect(SUPPORTED_CURRENCIES[currency.code]).toBe(currency);
        }
    });
});
