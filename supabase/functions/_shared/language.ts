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
