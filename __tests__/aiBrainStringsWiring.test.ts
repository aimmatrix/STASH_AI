/**
 * The AI brain v2 string modules are wired into the global translator:
 * constants/i18n/whisperStrings.ts (Whisper card + free check-in line) and
 * constants/i18n/atlasActionStrings.ts (Atlas proposals v2 + affordability
 * card). The per-module tests pin each table's contents; this pins the WIRING.
 * Source-keyed i18n fails silently (the English key renders), so an unmerged
 * module would ship English to seven languages with every other test green.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { ATLAS_ACTION_TRANSLATIONS } from '../constants/i18n/atlasActionStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { WHISPER_TRANSLATIONS } from '../constants/i18n/whisperStrings';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en') as LanguageCode[];

const MODULES = {
    whisperStrings: WHISPER_TRANSLATIONS,
    atlasActionStrings: ATLAS_ACTION_TRANSLATIONS,
};

afterEach(() => setActiveTranslationLanguage('en'));

describe.each(Object.entries(MODULES))('%s is merged into the auto-translation table', (_name, table) => {
    it.each(NON_ENGLISH)('%s: every key resolves to this module’s translation', (code) => {
        const entries = Object.entries(table[code] ?? {});
        expect(entries.length).toBeGreaterThan(0);
        const merged = getAutoTranslations(code);
        for (const [english, translated] of entries) {
            // Equal, not just present: nothing merged later overrides it.
            expect(merged[english]).toBe(translated);
        }
    });
});

describe('translateUiString resolves the new strings for the active language', () => {
    it('Whisper: the budget action and the free check-in line', () => {
        setActiveTranslationLanguage('de');
        expect(translateUiString('Edit budget')).toBe('Budget bearbeiten');
        expect(translateUiString('🧠 Spent anything today? Log it in a few seconds.'))
            .toBe('🧠 Heute etwas ausgegeben? Trag es in wenigen Sekunden ein.');
    });

    it('Atlas actions: a card button and a templated line keep their tokens', () => {
        setActiveTranslationLanguage('fr');
        expect(translateUiString('Set budget')).toBe(ATLAS_ACTION_TRANSLATIONS.fr?.['Set budget']);
        expect(translateUiString('Set budget')).not.toBe('Set budget');
        const template = translateUiString('Logged {done} of {total}. Try again to finish.');
        expect(template).not.toBe('Logged {done} of {total}. Try again to finish.');
        expect(template).toContain('{done}');
        expect(template).toContain('{total}');
    });

    it('English passes through untouched', () => {
        setActiveTranslationLanguage('en');
        expect(translateUiString('Edit budget')).toBe('Edit budget');
        expect(translateUiString('Set budget')).toBe('Set budget');
    });
});
