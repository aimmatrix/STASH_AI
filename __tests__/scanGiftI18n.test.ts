/**
 * Copy for the one-time "3 free scans" announcement must be translated in every
 * supported non-English language (source-keyed i18n fails silently otherwise).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SCAN_GIFT_TRANSLATIONS, SCAN_GIFT_UI_STRINGS } from '../constants/i18n/scanGiftStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const popup = readFileSync(join(__dirname, '..', 'components/ScanGiftPopup.tsx'), 'utf8');

describe.each(NON_ENGLISH)('scan announcement copy is translated in %s', lang => {
    const dict = SCAN_GIFT_TRANSLATIONS[lang] ?? {};

    it.each(SCAN_GIFT_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        if (/\{count\}/.test(src)) expect(translated).toContain('{count}');
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SCAN_GIFT_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it.each(['Not now', 'Try a scan', 'Close'])('the reused generic "%s" is translated', src => {
        expect(((getAutoTranslations(lang)?.[src]) ?? '').trim().length).toBeGreaterThan(0);
    });
});

describe('source strings match what the popup renders', () => {
    it('every source string is wired into the popup', () => {
        const names = ['SCAN_UNLOCKED_TITLE', 'SCAN_REMAINING_TITLE', 'SCAN_REMAINING_TITLE_ONE', 'SCAN_ANNOUNCEMENT_BODY', 'SCAN_ANNOUNCEMENT_DETAIL'];
        for (const n of names) expect({ n, used: popup.includes(n) }).toEqual({ n, used: true });
    });

    it('does not redeclare the generic strings', () => {
        for (const g of ['Not now', 'Try a scan', 'Close', 'Maybe later']) {
            expect(SCAN_GIFT_UI_STRINGS as readonly string[]).not.toContain(g);
        }
    });

    it('the old inaccurate copy is gone', () => {
        expect(popup).not.toMatch(/paper statement|A gift from Stash|1 free scan"/);
    });
});
