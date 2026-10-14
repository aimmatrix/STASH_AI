/**
 * __tests__/scanRouteI18n.test.ts
 *
 * "Scan transactions" vs "Analyse statement" (2026-10-14): every source string
 * in constants/i18n/scanRouteStrings.ts is translated in all seven non-English
 * languages, keeps {count} and the Stash / Pro brand, holds no stray keys, and
 * is really what the screens render (source-keyed i18n fails silently: an
 * edited literal would just show English).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SCAN_ROUTE_TRANSLATIONS, SCAN_ROUTE_UI_STRINGS } from '../constants/i18n/scanRouteStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(NON_ENGLISH)('scan route copy is translated in %s', lang => {
    const dict = SCAN_ROUTE_TRANSLATIONS[lang] ?? {};

    it.each(SCAN_ROUTE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (src.includes('Stash Pro')) expect(translated).toContain('Stash Pro');
        // What the app actually renders: the merged table carries it.
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SCAN_ROUTE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

describe('source strings match what the screens render', () => {
    const rendered = [
        source('app/scan-expenses.tsx'),
        source('components/BankImportScreen.tsx'),
        source('components/ExpenseEntry.tsx'),
        source('app/(tabs)/index.tsx'),
    ].join('\n');

    it.each(SCAN_ROUTE_UI_STRINGS)('%s', src => {
        expect(rendered).toContain(src);
    });
});
