// Runtime translation store for the global Text auto-translator.
//
// Holds the active language as a plain module variable (NOT React state) because
// the Text patch (lib/i18n/patchText.ts) runs outside the React tree and must look
// up translations synchronously during render. LanguageContext keeps `activeLang`
// in sync via setActiveTranslationLanguage().

import { getAutoTranslations } from '../../constants/i18n/autoStrings';
import { DEFAULT_LANGUAGE, type LanguageCode } from '../../constants/i18n/languages';

let activeLang: LanguageCode = DEFAULT_LANGUAGE;
const listeners = new Set<() => void>();

export function setActiveTranslationLanguage(lang: LanguageCode): void {
    if (lang === activeLang) return;
    activeLang = lang;
    // Notify every mounted <Text> (via useSyncExternalStore) so the whole app
    // re-translates immediately on a language change — no navigator remount.
    listeners.forEach((cb) => {
        try { cb(); } catch { /* one bad subscriber shouldn't block the rest */ }
    });
}

export function getActiveTranslationLanguage(): LanguageCode {
    return activeLang;
}

/** Subscribe to active-language changes (for useSyncExternalStore in components/Text). */
export function subscribeActiveLanguage(cb: () => void): () => void {
    listeners.add(cb);
    return () => { listeners.delete(cb); };
}

/**
 * Translate a static UI string by its English source. Returns the original for:
 * English, unknown strings, or empty input — so user data, numbers, amounts and
 * not-yet-translated UI all pass through unchanged. Tolerates surrounding
 * whitespace (JSX text nodes are often padded/indented).
 */
/**
 * Substitute {token} placeholders WITHOUT translating — for templates that are
 * already translated (e.g. the output of t()/tm() against constants/i18n/strings.ts).
 * Keys include their braces, matching fill() in components/friends/friendsCopy.ts.
 */
export function fillTokens(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [token, value]) => acc.split(token).join(value),
        template,
    );
}

export function translateUiString(text: string, language: LanguageCode = activeLang): string {
    if (language === DEFAULT_LANGUAGE || !text) return text;
    const table = getAutoTranslations(language);
    if (!table) return text;

    const direct = table[text];
    if (direct !== undefined) return direct;

    const trimmed = text.trim();
    if (trimmed && trimmed !== text) {
        const hit = table[trimmed];
        if (hit !== undefined) return text.replace(trimmed, hit);
    }
    return text;
}
