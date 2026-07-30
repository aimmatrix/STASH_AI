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

export interface GuidanceBand {
    /** e.g. "Entry" / "Mid" / "Stretch" — the model's own labelling. */
    label: string;
    /** Approximate band edges in the user's currency. ALWAYS rendered as a
     *  range with an "approximate" qualifier — never as a quoted price. */
    from: number;
    to: number;
    /** What this money actually buys, in category/family terms. */
    whatYouGet: string;
    /** What to check before committing. */
    lookFor: string;
    /** What has to give at this price. */
    compromise: string;
}

/**
 * Headroom over the realistic figure a band may still occupy. Price bands are
 * approximate by construction, so an exact cut would drop a band that is
 * honestly "about right"; 5% is the same tolerance product_discovery applies to
 * its own ceiling.
 */
export const BAND_CEILING_TOLERANCE = 1.05;

/**
 * Parse ONE model-authored band, refusing anything that would mislead.
 *
 * Lives here beside stripLinks because it is the same job: the model's output
 * is a proposal, not a fact. Links get removed; prices get held against what
 * the user will actually have. `ceiling` is that realistic figure.
 *
 * `ceiling <= 0` disables the cap, and that covers TWO cases on purpose:
 * capacity genuinely unknown, and capacity known to be zero. Clamping to zero
 * would drop every band and leave an empty card; instead the model is free to
 * answer "at £0 you are not getting this — but £30 would get you X", which is
 * both honest and actionable. Verified against the live model: at £0 it leads
 * with the gap, then offers small-savings bands rather than pretending.
 */
export function toBand(raw: any, ceiling: number): GuidanceBand | null {
    const from = Number(raw?.from);
    const to = Number(raw?.to);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;

    // The prompt asks for bands at or below the realistic figure, but a prompt
    // is a request. Unenforced, a model that ignores it puts a £2,000 band in
    // front of someone the app has just told they will realistically have £300
    // — the exact flattery the reality check above exists to remove, restored
    // one card lower. Enforced here because this is the last point that can.
    if (ceiling > 0 && from > ceiling * BAND_CEILING_TOLERANCE) return null;

    const band: GuidanceBand = {
        label: stripLinks(raw?.label).slice(0, 40),
        from: Math.max(0, from),
        // A band may STRADDLE the ceiling ("£300–£600" when £350 is realistic);
        // that is useful, so keep it and trim the top to the realistic figure
        // rather than dropping it, which would leave the user with nothing at
        // their own budget.
        //
        // Only straddling bands are trimmed. One sitting entirely inside the 5%
        // tolerance (£510–£520 against £500) is left alone: clamping its top to
        // £500 would put `to` below `from` and the inversion guard below would
        // then bin a band that was within grace all along.
        to: ceiling > 0 && Math.max(0, from) <= ceiling
            ? Math.min(Math.max(0, to), ceiling)
            : Math.max(0, to),
        whatYouGet: stripLinks(raw?.what_you_get).slice(0, 300),
        lookFor: stripLinks(raw?.look_for).slice(0, 300),
        compromise: stripLinks(raw?.compromise).slice(0, 300),
    };
    // An inverted band after trimming is noise, not guidance.
    if (band.to < band.from) return null;
    // A band with no prose is a rendering artefact, not guidance.
    return band.whatYouGet ? band : null;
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
