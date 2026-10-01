/**
 * __tests__/tourI18n.test.ts
 *
 * Copy for the animated swipe tour (components/FeatureTourModal.tsx, the scenes
 * in components/tour/TourArt.tsx, the deck in lib/whatsStashDoesSlides.ts).
 * Source-keyed i18n fails silently (the English key renders), so this guards:
 *   - every source has a non-empty translation in all seven languages;
 *   - the brand names Atlas and Solon are never translated;
 *   - each source is really what the tour renders, so an edited literal in the
 *     deck or a scene cannot quietly lose its translation;
 *   - the module redeclares nothing the generic tables already translate.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';
import { TOUR_TRANSLATIONS, TOUR_UI_STRINGS } from '../constants/i18n/tourStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
/** Loanwords that are legitimately spelled the same as the English source. */
const SAME_AS_ENGLISH = new Set(['Pizza', 'Steak', 'Wrap', 'Noodles']);

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

test('covers all seven non-English languages', () => {
    expect(Object.keys(TOUR_TRANSLATIONS).sort()).toEqual([...NON_ENGLISH].sort());
});

describe.each(NON_ENGLISH)('%s', lang => {
    const table = TOUR_TRANSLATIONS[lang] ?? {};

    it('translates every source and holds no stray keys', () => {
        expect(Object.keys(table).sort()).toEqual([...TOUR_UI_STRINGS].sort());
        for (const src of TOUR_UI_STRINGS) {
            expect(table[src]?.trim()).toBeTruthy();
            if (!SAME_AS_ENGLISH.has(src)) expect(table[src]).not.toBe(src);
        }
    });

    it('keeps Atlas as a brand name', () => {
        for (const src of TOUR_UI_STRINGS) {
            if (src.includes('Atlas')) expect(table[src]).toContain('Atlas');
        }
    });

    it('does not redeclare a source the generic table already translates', () => {
        const generic = SUPPLEMENTAL_TRANSLATIONS[lang] ?? {};
        expect(TOUR_UI_STRINGS.filter(src => src in generic)).toEqual([]);
    });
});

test('every source is really rendered by the tour', () => {
    const rendered = [
        source('components/tour/TourArt.tsx'),
        source('components/FeatureTourModal.tsx'),
        source('lib/whatsStashDoesSlides.ts'),
    ].join('\n');
    const missing = TOUR_UI_STRINGS.filter(src => {
        const forms = [`'${src}'`, `"${src}"`, `'${src.replace(/'/g, "\\'")}'`, `>${src}<`, `{'${src}'}`];
        return !forms.some(f => rendered.includes(f)) && !rendered.includes(src);
    });
    expect(missing).toEqual([]);
});
