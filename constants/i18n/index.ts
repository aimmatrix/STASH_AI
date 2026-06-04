// i18n entry point. Lightweight, dependency-free translation lookup.
//
// Usage:
//   import { t } from '@/constants/i18n';  // or relative
//   t('save', language)   // -> 'Save' / 'Speichern' / ...
//
// In components, prefer the useTranslation() hook (context/LanguageContext.tsx),
// which binds the current language so you can just call tr('save').

import { DEFAULT_LANGUAGE, type LanguageCode } from './languages';
import { EN_STRINGS, STRINGS, type StringKey } from './strings';

export { LANGUAGES, SUPPORTED_LANGUAGE_CODES, DEFAULT_LANGUAGE, getLanguage, isSupportedLanguage, isRtlLanguage, languageEnglishName, defaultLanguageForRegion } from './languages';
export type { LanguageCode } from './languages';
export type { StringKey } from './strings';
export { STRINGS, EN_STRINGS } from './strings';

/**
 * Translate a key for a given language. Falls back to English, then to the key
 * itself — so a missing translation degrades gracefully and never throws.
 */
export function t(key: StringKey, lang: LanguageCode = DEFAULT_LANGUAGE): string {
    return STRINGS[lang]?.[key] ?? EN_STRINGS[key] ?? key;
}
