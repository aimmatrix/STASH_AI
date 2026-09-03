// Supported app languages — derived from the countries Stash supports.
//
// English (UK/US/Canada/Ireland/Nigeria/UAE/Oman), Arabic (UAE/Oman), Turkish
// (Turkey), German (Germany), French (France/Canada), Spanish (Spain), Dutch
// (Netherlands), Italian (Italy). Arabic is right-to-left.
//
// Language is a SEPARATE preference from country/currency: a user in Germany can
// read the app in English, and a user in the UK can read it in French. We persist
// it on profiles.language and resolve override → profile → device → 'en'.

export const LANGUAGES = [
    { code: 'en', englishName: 'English', nativeName: 'English', rtl: false },
    { code: 'ar', englishName: 'Arabic', nativeName: 'العربية', rtl: true },
    { code: 'de', englishName: 'German', nativeName: 'Deutsch', rtl: false },
    { code: 'fr', englishName: 'French', nativeName: 'Français', rtl: false },
    { code: 'es', englishName: 'Spanish', nativeName: 'Español', rtl: false },
    { code: 'it', englishName: 'Italian', nativeName: 'Italiano', rtl: false },
    { code: 'nl', englishName: 'Dutch', nativeName: 'Nederlands', rtl: false },
    { code: 'tr', englishName: 'Turkish', nativeName: 'Türkçe', rtl: false },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const SUPPORTED_LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as readonly LanguageCode[];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

/** Look up a language's metadata; falls back to English. */
export function getLanguage(code: string | null | undefined) {
    return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0];
}

/** Is this a supported language code? */
export function isSupportedLanguage(code: string | null | undefined): code is LanguageCode {
    return !!code && (SUPPORTED_LANGUAGE_CODES as readonly string[]).includes(code);
}

/** True if the language is written right-to-left (Arabic). */
export function isRtlLanguage(code: string | null | undefined): boolean {
    return getLanguage(code).rtl;
}

/** English name for a language code — used when telling the AI which language to reply in. */
export function languageEnglishName(code: string | null | undefined): string {
    return getLanguage(code).englishName;
}

// Best-guess default language for a country/region code, used only as a hint when
// the device language is unknown/unsupported. Most regions default to English; the
// non-English-first markets map to their primary language.
const REGION_LANGUAGE_HINT: Record<string, LanguageCode> = {
    TR: 'tr',
    DE: 'de',
    FR: 'fr',
    ES: 'es',
    IT: 'it',
    NL: 'nl',
    EG: 'ar',
};

export function defaultLanguageForRegion(regionCode: string | null | undefined): LanguageCode {
    const iso = regionCode?.trim().toUpperCase();
    return (iso && REGION_LANGUAGE_HINT[iso]) || DEFAULT_LANGUAGE;
}
