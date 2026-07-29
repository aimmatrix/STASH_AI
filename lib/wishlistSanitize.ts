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

/**
 * Currency-amount tokens in the forms a model reaches for: "£200", "200 GBP",
 * "under 200", "$1,499.99". Stripped from search queries because a price in the
 * query is the model asserting a price — and the band is applied by the API
 * filter, from the user's own projection, not by the words in the search box.
 */
const PRICE_LIKE = new RegExp(
    [
        // The qualifier form MUST come first. Alternation is first-match-wins,
        // so if the bare "£200" branch ran first it would consume the amount and
        // leave "under" stranded as a search word.
        '\\b(?:under|below|max|maximum|up\\s+to|around|about|approx\\.?)\\s+[£$€₺]?\\s*\\d[\\d,.]*(?:\\s*(?:gbp|usd|eur|try|aed|omr|ngn|cad|aud|k)\\b)?',
        '[£$€₺]\\s*\\d[\\d,.]*',                                   // £200, $1,499.99
        '\\b\\d[\\d,.]*\\s*(?:gbp|usd|eur|try|aed|omr|ngn|cad|aud|k)\\b', // 200 GBP, 2k
    ].join('|'),
    'gi',
);

/**
 * Search-engine operators, removed whole (operator AND its argument).
 *
 * These run BEFORE the link strip: "site:ebay.co.uk" would otherwise lose its
 * domain to URL_LIKE and leave a bare "site" behind, which then survives the
 * punctuation pass as a meaningless search word.
 */
const SEARCH_OPERATOR = /\b(?:site|inurl|intitle|intext|filetype|allintext):\S*/gi;

/**
 * Turn a model-authored search string into something safe to send to a product
 * API as a query.
 *
 * This is NOT about the query being "good" — a weak query just returns weak
 * results, which is a product problem rather than a truthfulness one. It is
 * about the query being only a query: no link, no price, no site name, and
 * short enough that it cannot smuggle prose into a search box.
 *
 * Returns null when nothing usable survives, so the caller drops it rather than
 * searching for an empty string.
 */
export function toSearchQuery(value: unknown): string | null {
    if (typeof value !== 'string') return null;

    const cleaned = stripLinks(value.replace(SEARCH_OPERATOR, ' '))
        .replace(PRICE_LIKE, ' ')
        // Keep letters, digits and spaces only. Marketplace search boxes ignore
        // punctuation anyway, and dropping it removes the quoting/operator
        // tricks ("-refurb", 'site:') that would change what the search means.
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
        .toLowerCase();

    if (cleaned.length < 3) return null;

    // Six words is the shape of a real product search. Longer is a sentence,
    // and a sentence in a search box returns noise.
    const words = cleaned.split(' ').filter(Boolean).slice(0, 6);
    if (words.length === 0) return null;

    const query = words.join(' ');
    return query.length >= 3 ? query : null;
}
