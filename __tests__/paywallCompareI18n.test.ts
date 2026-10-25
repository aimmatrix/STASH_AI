/**
 * The paywall's Free / Pro switch: every new source must be translated in
 * every non-English language. Source-keyed i18n fails silently (the English
 * key renders), so this guards that each source has a real translation, that
 * {count} survives, that the table holds no stray keys, and that the component
 * still renders these exact sources.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { fillTokens } from '../lib/i18n/translationStore';
import {
    PAYWALL_COMPARE_TRANSLATIONS,
    PAYWALL_COMPARE_UI_STRINGS,
} from '../constants/i18n/paywallCompareStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
// Reused generic sources: the switch relies on them being translated already.
const REUSED = ['Free', 'Pro', 'Unlimited', 'Solon calls', 'Rent', 'Eating out', 'Subscriptions', 'Good'];

describe.each(NON_ENGLISH)('paywall Free / Pro copy is translated in %s', (lang) => {
    const dict = PAYWALL_COMPARE_TRANSLATIONS[lang] ?? {};

    it.each(PAYWALL_COMPARE_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        expect(fillTokens(translated, { '{count}': '5' })).not.toMatch(/[{}]/);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(PAYWALL_COMPARE_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });

    it('reaches the merged table, with the reused generic sources present', () => {
        const table = getAutoTranslations(lang) ?? {};
        for (const src of PAYWALL_COMPARE_UI_STRINGS) expect(table[src]).toBe(dict[src]);
        for (const src of REUSED) expect(typeof table[src]).toBe('string');
    });
});

it('the switch renders these exact sources', () => {
    const file = readFileSync(join(__dirname, '..', 'components/pro/FreeVsProCompare.tsx'), 'utf8');
    for (const src of [...PAYWALL_COMPARE_UI_STRINGS, ...REUSED]) expect(file).toContain(`'${src}'`);
});
