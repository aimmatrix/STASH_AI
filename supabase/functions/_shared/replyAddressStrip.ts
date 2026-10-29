// supabase/functions/_shared/replyAddressStrip.ts
//
// Deterministic removal of terms of address from a model reply, applied
// AFTER generation.
//
// Prompt wording does not hold this. The 2026-09-18 bench showed a banned
// nickname coming back by turn 3, which is why standingRequests.ts quotes the
// user's own words at the end of the prompt and solonCharacters.ts deletes the
// "Address them as" line outright. Both are still prompt-side, and on the
// 2026-09-20 bench the posh banker reached for "my dear fellow" on turn 3 even
// with that exact phrase named in its ban — a period-banker prior a prompt
// cannot argue with. So the last line of defence is a strip on the output.
//
// Two sets, because they answer two different questions:
//   ALWAYS      — endearments no character is ever licensed to use. The banker
//                 is the one who reaches for them, and every one of them
//                 guesses at a gender the app was never told.
//   ON_BAN_ONLY — the terms a character IS licensed to use ("bestie", "beta",
//                 "my child"...), stripped only once the user has asked for no
//                 pet names.
//
// The bar for a pattern here is that a false strip is worse than a miss: a
// mangled sentence ships to a paying user, a missed nickname is a joke that
// lands slightly wrong. So single ordinary words ("man", "mate") are removed
// only when commas make them unmistakably vocative, and nothing is rewritten —
// text is only ever deleted, then the punctuation tidied up behind it.

/** A term and how confident we can be that it is being used as a vocative. */
interface AddressTerm {
    term: string;
    /**
     * true  — an ordinary English word ("man"), so only a comma-delimited
     *         occurrence counts as a term of address.
     * false — distinctive enough ("bestie", "my dear fellow") that a
     *         sentence-initial use is a vocative with or without the comma.
     */
    commaRequired: boolean;
}

/** Never licensed for any character, so always stripped. */
const ALWAYS: AddressTerm[] = [
    'my dear fellow', 'my dear chap', 'my dear boy', 'my dear girl', 'my dear lady',
    'dear fellow', 'dear chap', 'dear boy', 'dear girl', 'dear heart', 'dear lady',
    'old chap', 'old sport', 'old boy', 'old girl', 'old bean', 'old thing',
    'my dear',
].map((term) => ({ term, commaRequired: false }));

/** Licensed by some character; stripped only when the user banned pet names. */
const ON_BAN_ONLY: AddressTerm[] = [
    { term: 'my child', commaRequired: false },
    { term: 'this child', commaRequired: false },
    { term: 'my friend', commaRequired: false },
    { term: 'young one', commaRequired: false },
    { term: 'bestie', commaRequired: false },
    { term: 'beta', commaRequired: false },
    { term: 'bro', commaRequired: false },
    { term: 'buddy', commaRequired: false },
    { term: 'pal', commaRequired: true },
    { term: 'mate', commaRequired: true },
    { term: 'man', commaRequired: true },
];

// Longest first: "my dear fellow" must be tried before "my dear", or the
// shorter match leaves "fellow" stranded in the sentence.
function byLengthDesc(a: AddressTerm, b: AddressTerm): number {
    return b.term.length - a.term.length;
}

function escapeRe(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Start of string, or just past a sentence ending, or past a dash.
const SENTENCE_START = String.raw`(^|[.!?…]["')\]]?\s+|[—–]\s+)`;

function stripTerm(text: string, { term, commaRequired }: AddressTerm): string {
    const t = escapeRe(term);
    let out = text;

    // "..., bestie." / "..., bestie" at a clause or sentence end.
    // Starts only where a whitespace run starts: an unanchored \s* re-scanned 30k spaces from every
    // position (9 s on a reply of spaces, round 4 timings).
    out = out.replace(new RegExp(String.raw`(?<!\s)\s*,\s*${t}\s*(?=[.!?,;:]|$)`, 'gi'), '');

    // "No, bestie, absolutely not." — comma on both sides, mid-sentence.
    out = out.replace(new RegExp(String.raw`(,\s*)${t}\s*,\s*`, 'gi'), '$1');

    // Sentence-initial. Carries the capital, so the next word inherits it.
    const lead = commaRequired ? String.raw`,\s*` : String.raw`(?:,\s*|\s+)`;
    out = out.replace(
        new RegExp(`${SENTENCE_START}(${t})${lead}([A-Za-z])`, 'gi'),
        (_m, pre: string, matched: string, next: string) =>
            pre + (matched[0] === matched[0].toUpperCase() ? next.toUpperCase() : next.toLowerCase()),
    );

    // A vocative standing as its own sentence: "Bestie. Are you mad?"
    if (!commaRequired) {
        out = out.replace(new RegExp(`${SENTENCE_START}${t}\\s*[.!?]+\\s*`, 'gi'), '$1');
    }

    return out;
}

function tidy(text: string): string {
    return text
        .replace(/\s+([.,!?;:])/g, '$1')       // " ," left by a removal
        .replace(/([,;:])\s*([.!?])/g, '$2')   // ", ?" -> "?"
        .replace(/,\s*,/g, ',')                // ", ," -> ","
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/^[\s,;:]+/, '')
        .replace(/\n[ \t]*,\s*/g, '\n')
        .trimEnd();
}

/**
 * Remove terms of address from one reply.
 *
 * `addressBanned` is the user's own standing request (see standingRequests.ts):
 * false strips only the never-licensed endearments, true also strips every
 * character's own nickname.
 */
export function stripAddressTermsFromReply(reply: string, addressBanned: boolean, allowed: readonly string[] = []): string {
    if (typeof reply !== 'string' || reply.length === 0) return reply;
    // A nickname the user allowed by name under a blanket ban ("No nicknames except bestie") stays.
    const keep = new Set(allowed.map((t) => t.toLowerCase()));
    const banned = ON_BAN_ONLY.filter((t) => !keep.has(t.term));
    const terms = (addressBanned ? [...ALWAYS, ...banned] : [...ALWAYS]).sort(byLengthDesc);
    let out = reply;
    for (const term of terms) out = stripTerm(out, term);
    return out === reply ? reply : tidy(out);
}

/**
 * Same strip applied to `text_reply` inside an atlas_chat envelope. A reply
 * that is not a parseable envelope comes back untouched — the client's salvage
 * path handles those, and half-rewriting one would be worse than leaving it.
 */
export function withStrippedAddressTerms(raw: string, addressBanned: boolean, allowed: readonly string[] = []): string {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return raw;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return raw;
    const env = parsed as Record<string, unknown>;
    if (typeof env.text_reply !== 'string') return raw;
    const cleaned = stripAddressTermsFromReply(env.text_reply, addressBanned, allowed);
    if (cleaned === env.text_reply) return raw;
    env.text_reply = cleaned;
    return JSON.stringify(parsed);
}
