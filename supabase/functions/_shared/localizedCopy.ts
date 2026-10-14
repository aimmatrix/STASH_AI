// Deterministic server replies use the same exact-source catalog as the app.
// No model call, mutable global locale, or transformation of interpolated data.
import { LANGUAGE_REPAIR_TRANSLATIONS } from '../../../constants/i18n/languageRepairStrings.ts';
import { ATLAS_ACTION_TRANSLATIONS } from '../../../constants/i18n/atlasActionStrings.ts';
import { EN_STRINGS, STRINGS } from '../../../constants/i18n/strings.ts';
import type { LanguageCode } from '../../../constants/i18n/languages.ts';

export function localizedCopy(source: string, language?: string, values: Record<string, string | number> = {}): string {
    const code = language as LanguageCode;
    const curatedKey = (Object.keys(EN_STRINGS) as (keyof typeof EN_STRINGS)[]).find(key => EN_STRINGS[key] === source);
    const template = LANGUAGE_REPAIR_TRANSLATIONS[code]?.[source]
        ?? ATLAS_ACTION_TRANSLATIONS[code]?.[source]
        ?? (curatedKey ? STRINGS[code]?.[curatedKey] : undefined)
        ?? source;
    return template.replace(/\{(\w+)\}/g, (token, key: string) => Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : token);
}
