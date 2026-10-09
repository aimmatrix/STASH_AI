/**
 * __tests__/storeBilledI18n.test.ts
 *
 * "Which app is this?" copy for store-billed subscriptions must be translated in
 * every supported non-English language and reach the app through the merged
 * table. Source-keyed i18n fails silently (the English key renders), so this
 * guards completeness, the {store} placeholder, and that each source is really
 * rendered by one of the three surfaces.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STORE_BILLED_TRANSLATIONS, STORE_BILLED_UI_STRINGS } from '../constants/i18n/storeBilledStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
// "via {store}" is the same word in French and Dutch.
const SAME_AS_ENGLISH = new Set(['fr:via {store}', 'nl:via {store}']);

const surfaces = ['components/SubscriptionEditSheet.tsx', 'components/SubscriptionCarousel.tsx', 'app/obligations.tsx']
    .map(file => readFileSync(join(__dirname, '..', file), 'utf8'))
    .join('\n');

describe.each(NON_ENGLISH)('store-billed copy is translated in %s', lang => {
    const dict = STORE_BILLED_TRANSLATIONS[lang] ?? {};

    it.each(STORE_BILLED_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        if (!SAME_AS_ENGLISH.has(`${lang}:${src}`)) expect(translated).not.toBe(src);
        if (src.includes('{store}')) expect(translated).toContain('{store}');
        if (src.includes('iCloud+')) expect(translated).toContain('iCloud+');
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(STORE_BILLED_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

it('every source string is rendered through translateUiString', () => {
    for (const src of STORE_BILLED_UI_STRINGS) {
        expect({ src, used: surfaces.includes(`translateUiString('${src}')`) }).toEqual({ src, used: true });
    }
});
