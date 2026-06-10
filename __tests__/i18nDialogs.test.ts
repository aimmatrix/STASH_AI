/**
 * __tests__/i18nDialogs.test.ts
 *
 * Guards the dialog/placeholder i18n pass: every dialog string ships a
 * translation in every supported language, translations preserve {placeholders},
 * and the merged AUTO_TRANSLATIONS table (what Alert dialogs and TextInput
 * placeholders actually look up through translateUiString) resolves them.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { DIALOG_TRANSLATIONS } from '../constants/i18n/dialogStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
  setActiveTranslationLanguage,
  translateUiString,
} from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const placeholdersOf = (s: string) => (s.match(/\{[a-zA-Z0-9_]+\}/g) ?? []).sort().join(',');

afterEach(() => setActiveTranslationLanguage('en'));

describe('dialog translation tables', () => {
  it('cover every language with the same key set', () => {
    const reference = Object.keys(DIALOG_TRANSLATIONS.de ?? {}).sort();
    expect(reference.length).toBeGreaterThan(0);
    for (const lang of NON_ENGLISH) {
      const table = DIALOG_TRANSLATIONS[lang];
      expect(table).toBeDefined();
      expect(Object.keys(table!).sort()).toEqual(reference);
    }
  });

  it('have no empty translations and preserve {placeholders}', () => {
    for (const lang of NON_ENGLISH) {
      for (const [src, translated] of Object.entries(DIALOG_TRANSLATIONS[lang] ?? {})) {
        expect(translated.trim()).not.toBe('');
        expect(placeholdersOf(translated)).toBe(placeholdersOf(src));
      }
    }
  });

  it('are merged into AUTO_TRANSLATIONS (the lookup Alert/placeholder translation uses)', () => {
    for (const lang of NON_ENGLISH) {
      for (const [src, translated] of Object.entries(DIALOG_TRANSLATIONS[lang] ?? {})) {
        expect(AUTO_TRANSLATIONS[lang][src]).toBe(translated);
      }
    }
  });
});

describe('translateUiString with dialog strings', () => {
  it('translates a known alert title in the active language', () => {
    setActiveTranslationLanguage('de');
    expect(translateUiString('Delete bill?')).toBe(DIALOG_TRANSLATIONS.de!['Delete bill?']);
  });

  it('passes unknown (interpolated) strings through unchanged', () => {
    setActiveTranslationLanguage('de');
    expect(translateUiString('Delete "Netflix £12.99"?')).toBe('Delete "Netflix £12.99"?');
  });

  it('is a no-op in English', () => {
    setActiveTranslationLanguage('en');
    expect(translateUiString('Delete bill?')).toBe('Delete bill?');
  });
});
