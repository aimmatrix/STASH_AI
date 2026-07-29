// lib/wishlistSanitize.ts
//
// The link guarantee for AI Suggest, kept deliberately dependency-free.
//
// Split out of lib/wishlistGuidance.ts so it imports NOTHING: that module
// reaches gemini_v2 → expo-linking → expo-modules-core, which cannot load under
// jest (see __tests__ setup and the documented expo-modules-core crash). This
// rule is the single most important thing in the feature to have covered by
// tests, so it must be testable without a native module graph — the same reason
// lib/goalPriority.ts and lib/goalEvents.ts are kept pure.
//
// WHY IT EXISTS: when Gemini is given the googleSearch tool it receives no real
// hrefs, so every URL it types is fabricated. This feature therefore uses no
// grounding and asks for no links — but a prompt instruction is a request, not
// a guarantee. This is the guarantee.

/**
 * Anything URL-shaped, including the bare-domain forms a model reaches for when
 * told not to emit links ("check chrono24.com"). Deliberately aggressive: a
 * false positive costs a few characters of prose, a false negative ships a
 * fabricated link to a product that does not exist at a price that is not real.
 */
const URL_LIKE = new RegExp(
    [
        '\\b(?:https?://|www\\.)\\S+',                       // http(s):// and www.
        '\\b[a-z0-9][a-z0-9-]*\\.(?:com|co\\.uk|net|org|io|shop|store|de|fr|es|it|nl|tr|ae)\\b(?:/\\S*)?',
    ].join('|'),
    'gi',
);

/** Markdown links go first and whole — label included. Keeping the label would
 *  leave "see this listing" pointing nowhere, which reads as a broken link
 *  rather than as absent. */
const MARKDOWN_LINK = /\[[^\]]*\]\([^)]*\)/g;

/**
 * Remove every URL-shaped token from a model-authored string.
 *
 * Non-strings return '' rather than throwing: this runs over parsed JSON whose
 * shape is only as trustworthy as the model that produced it.
 */
/** Source for a fresh matcher — the module-level regex is /g/ and therefore
 *  carries `lastIndex` between calls, which makes `.test()` alternate. */
function urlLike(): RegExp {
    return new RegExp(URL_LIKE.source, 'gi');
}

export function stripLinks(value: unknown): string {
    if (typeof value !== 'string') return '';
    return value
        // Order matters. Markdown links first: their own trailing "(...)" would
        // otherwise be eaten by the parenthetical pass below, stranding the
        // "[label]" behind.
        .replace(MARKDOWN_LINK, '')
        // A parenthetical that existed to carry a link is noise once the link is
        // gone — "(see example.com)" should vanish entirely rather than survive
        // as "(see )". Done before the general strip, while the URL is still
        // there to identify it.
        .replace(/\s*\([^)]*\)/g, (group) => (urlLike().test(group) ? '' : group))
        .replace(URL_LIKE, '')
        // Tidy the punctuation the removal leaves behind ("check , it is fine").
        .replace(/\(\s*\)/g, '')
        .replace(/\s+([,.;:!?])/g, '$1')
        .replace(/\s{2,}/g, ' ')
        .trim();
}
