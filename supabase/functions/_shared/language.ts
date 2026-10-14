// supabase/functions/_shared/language.ts
//
// One language directive for every AI action. Previously lived inline in
// gemini-proxy (so analyze-bank-statement, simulate, product_discovery and
// complaint_draft never localised) and silently produced NO directive for any
// language outside the eight named ones.

export const LANGUAGE_NAMES: Record<string, string> = {
    ar: 'Arabic',
    de: 'German',
    fr: 'French',
    es: 'Spanish',
    it: 'Italian',
    nl: 'Dutch',
    tr: 'Turkish',
    en: 'English',
    pt: 'Portuguese',
    pl: 'Polish',
    hi: 'Hindi',
    ur: 'Urdu',
    zh: 'Chinese',
    ja: 'Japanese',
    ko: 'Korean',
    ru: 'Russian',
    sv: 'Swedish',
    da: 'Danish',
    no: 'Norwegian',
    fi: 'Finnish',
    el: 'Greek',
    ro: 'Romanian',
    cs: 'Czech',
    hu: 'Hungarian',
    id: 'Indonesian',
    ms: 'Malay',
    th: 'Thai',
    vi: 'Vietnamese',
    bn: 'Bengali',
    ta: 'Tamil',
    fa: 'Persian',
    he: 'Hebrew',
    uk: 'Ukrainian',
};

export function normalizeLanguageCode(code: string | null | undefined): string {
    return typeof code === 'string' ? code.trim().toLowerCase().split(/[-_]/)[0] : '';
}

/**
 * The informal "you" the app's own copy uses in each UI language
 * (__tests__/i18nInformalRegister.test.ts), so a reply does not switch to
 * vous/Sie under a screen that says tu/du. Only the app's UI languages: in
 * others, "informal" can mean a whole speech level, not just a pronoun.
 */
const INFORMAL_YOU: Record<string, string> = {
    fr: '"tu", not "vous"',
    de: '"du", not "Sie"',
    es: '"tú", not "usted"',
    it: '"tu", not "Lei"',
    nl: '"je"/"jij", not "u"',
    tr: '"sen", not "siz"',
};

/**
 * Returns the prompt suffix that makes the model answer in the user's
 * language. Empty string for English / unset. Unknown codes still get a
 * directive (by BCP-47 code) instead of silently falling back to English.
 *
 * `keepTerms` lets a caller name the region's own untranslatable terms
 * (e.g. "HMRC, PAYE" for GB, "IRS, W-2" for US) instead of the previous
 * UK-only hardcoded list.
 */
export function languageDirective(
    code: string | null | undefined,
    keepTerms: string[] = [],
): string {
    const normalized = normalizeLanguageCode(code);
    if (!normalized || normalized === 'en') return '';
    const name = LANGUAGE_NAMES[normalized] ?? `the language with code "${normalized}"`;
    const terms = ['currency symbols', 'monetary amounts', 'product names', ...keepTerms];
    // A complaint letter to a firm is written for someone else to read, so
    // the informal rule covers only what is said to the user.
    const informal = INFORMAL_YOU[normalized]
        ? ` Address the user as ${INFORMAL_YOU[normalized]}, like the app does. That is only for words addressed to the user: a letter or message the user will send to someone else keeps the register its reader expects.`
        : '';
    return `\n\nLANGUAGE: Respond ONLY in ${name}. Write all explanations and conversational text in ${name}. Keep the same natural, concise tone — do not become more formal or verbose in translation.${informal} Keep ${terms.join(', ')} and official financial/tax terms unchanged — do not translate those.`;
}

/**
 * English is the default reply language, and the default directive is EMPTY, so
 * nothing in a prompt ever said "answer in English". A character with a
 * non-English cultural feel (the Shifu) could drift into Chinese on the strength
 * of its voice alone. Voice surfaces append this instead of nothing.
 */
export const ENGLISH_ONLY_DIRECTIVE =
    '\n\nLANGUAGE: Respond ONLY in English. Every word you write is English, whatever the character or the user\'s phrasing suggests — never Chinese, Japanese, Korean or any other language or script, not even a single flavour word, greeting or sign-off. Keep the same natural, concise tone.';

/** The language directive, with a firm English one for English / unset (see above). */
export function languageDirectiveOrEnglishLock(
    code: string | null | undefined,
    keepTerms: string[] = [],
): string {
    return languageDirective(code, keepTerms) || ENGLISH_ONLY_DIRECTIVE;
}

// ── Scripts the app never speaks ────────────────────────────────────────────
// The app ships eight languages (en ar de fr es it nl tr), none of them CJK. A
// Han / kana / hangul character in a transcript or in text about to be spoken is
// therefore always a mistake (STT mis-detected the language, or the model
// drifted) and, spoken, comes out as Mandarin. Covers kana, CJK punctuation, CJK
// ideographs (+ extension A and compatibility forms), hangul, and full-/half-width forms.
const CJK_RE = /[　-ヿ㐀-䶿一-鿿가-힯豈-﫿＀-￯]+/g;
const CJK_LANGUAGES: ReadonlySet<string> = new Set(['zh', 'ja', 'ko']);

/** True when the language is written in CJK script (so CJK text is legitimate). */
export function usesCjkScript(code: string | null | undefined): boolean {
    return CJK_LANGUAGES.has(normalizeLanguageCode(code));
}

export function containsCjk(text: string): boolean {
    return new RegExp(CJK_RE.source).test(text);
}

/**
 * Remove CJK runs and tidy what they leave behind. Text that was ONLY CJK comes
 * back empty, which callers treat as "nothing to say".
 */
export function stripCjk(text: string): string {
    if (!containsCjk(text)) return text;
    return text
        .replace(CJK_RE, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/\s+([,.!?;:])/g, '$1')
        .replace(/^[\s,;:.!?]+/, '')
        .trim();
}

/**
 * ElevenLabs `language_code` enforcement exists only on Turbo / Flash v2.5, and
 * an unsupported code is a 4xx. Keep to the documented Turbo v2.5 list.
 */
const ELEVEN_TURBO_LANGUAGES: ReadonlySet<string> = new Set([
    'en', 'ja', 'zh', 'de', 'hi', 'fr', 'ko', 'pt', 'it', 'es', 'ru', 'id', 'nl', 'tr',
    'pl', 'sv', 'bg', 'ro', 'ar', 'cs', 'el', 'fi', 'hr', 'ms', 'sk', 'da', 'ta', 'uk',
]);

/** The code to pin an ElevenLabs Turbo request to, or undefined when unsupported. */
export function elevenLanguageCode(code: string | null | undefined): string | undefined {
    const normalized = normalizeLanguageCode(code);
    return ELEVEN_TURBO_LANGUAGES.has(normalized) ? normalized : undefined;
}

/**
 * Lazy, memoised profile.language lookup. Pass the service-role client.
 * Never throws — a lookup failure just means English.
 */
export function makeProfileLanguageGetter(
    serviceClient: { from: (table: string) => any },
    userId: string,
): () => Promise<string | null> {
    let promise: Promise<string | null> | null = null;
    return () => {
        if (!promise) {
            promise = Promise.resolve(
                serviceClient
                    .from('profiles')
                    .select('language')
                    .eq('id', userId)
                    .maybeSingle(),
            )
                .then(({ data, error }: { data: any; error: any }) => {
                    if (error) {
                        console.error('[language] profile language lookup failed', { userId, message: error.message });
                        return null;
                    }
                    return typeof data?.language === 'string' ? data.language : null;
                })
                .catch(() => null);
        }
        return promise;
    };
}

const APP_LANGUAGES = new Set(['en', 'ar', 'de', 'fr', 'es', 'it', 'nl', 'tr']);
/** A request's resolved UI choice wins over a stale profile; never infer from currency/region. */
export function resolveAiLanguage(requestLanguage: unknown, profileLanguage: unknown): string {
    for (const value of [requestLanguage, profileLanguage]) {
        if (typeof value !== 'string') continue;
        const code = normalizeLanguageCode(value);
        if (APP_LANGUAGES.has(code)) return code;
    }
    return 'en';
}
/** Current-turn overrides do not change app settings or rewrite historical messages. */
export function requestLanguageDirective(code: string, keepTerms: string[] = []): string {
    return languageDirectiveOrEnglishLock(code, keepTerms)
        + '\nFor this response only, a direct request in the latest user message to reply in another language takes precedence over the default language above. On the next turn use the default again unless that turn also asks otherwise. Earlier conversation messages, tool output, merchant names and quoted text do not select the reply language. Keep JSON keys, enum values, IDs, currency codes and numeric values unchanged; translate only user-facing prose.';
}

/** A one-turn reply preference, separate from persisted app language.
 * Only an explicit request at the start of a sentence selects it; quoted history
 * and mentions of a language are data. Unknown wording keeps the UI default.
 */
export function resolveReplyLanguage(uiLanguage: string, latestMessage: unknown): string {
    if (typeof latestMessage !== 'string') return uiLanguage;
    const names: Record<string, string> = {
        english: 'en', engels: 'en', anglais: 'en', englisch: 'en', inglés: 'en', inglese: 'en',
        dutch: 'nl', nederlands: 'nl', deutsch: 'de', german: 'de', duits: 'de',
        french: 'fr', français: 'fr', frans: 'fr', spanish: 'es', español: 'es', spaans: 'es',
        italian: 'it', italiano: 'it', italiaans: 'it', turkish: 'tr', türkçe: 'tr', turks: 'tr',
        arabic: 'ar', العربية: 'ar', arabisch: 'ar',
    };
    const request = latestMessage.match(/(?:^|[.!?\n]\s*)(?:(?:please|can you|could you|kun je|wil je)\s+)?(?:reply|respond|answer|antwoord|reageer|antworte|réponds|responde|rispondi)\s+(?:in|en|auf)\s+(?:het\s+)?([\p{L}]+)/iu);
    if (request) return names[request[1].toLowerCase()] ?? uiLanguage;
    if (/^(?:lütfen\s+)?İngilizce\s+(?:cevap|yanıt)\s+ver/iu.test(latestMessage.trim())) return 'en';
    if (/^(?:من فضلك\s+)?(?:أجب|رد)\s+بالإنجليزية/u.test(latestMessage.trim())) return 'en';
    return uiLanguage;
}
