// lib/voice/spokenReply.ts
// PURE clean-up of a Solon reply that is about to be SPOKEN on a call. No native
// imports, so jest tests it directly.
//
// The voice prompt asks for plain speech, but a model reply is not guaranteed to
// follow it, and speakableText.ts only fixes money, percentages and markdown. What
// is left is read aloud by the TTS engine literally or oddly: an emoji becomes its
// name or a gap, "*sighs*" is read as the word "sighs", "sooooo" and "hahahahaha"
// are spelled out letter by letter, and a run of "!!!" or "?!?!" becomes a stack of
// pauses. This removes exactly those, and nothing else:
//
//   - emoji and pictographs
//   - a short stage direction — "*laughs*", "(sighs)", "[pause]", "_clears throat_" —
//     only when it opens with a known theatrical action, so "(that's £40)", "(pause
//     the subscription)" and "*really* good" survive
//   - a letter stretched past what any word needs ("sooooo" → "soo"; a capital run
//     needs four, so "III" in "World War III" is safe, and "www" is left alone)
//   - "hahahaha" / "hehehe" → two beats; the same word said four or more times in a
//     row ("no no no no no") → three
//   - runs of "!" / "?" and of dots
//
// Numbers, amounts, dates, names and every ordinary word are untouched. It never
// rewrites a word, so it cannot change a financial figure or a decision. What it
// cannot do: spot phonetic spellings ("gonna", "dis") or a joke that is too long.
// Those are prompt-side (character voice) and listening-check territory.

// Explicit ranges rather than \p{Extended_Pictographic}: the pictograph blocks plus the
// handful of stray symbols that read badly aloud. FE0F / 200D / 20E3 are the invisible
// glue that rides with emoji (variation selector, joiner, keycap).
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{231A}\u{231B}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{25AA}\u{25AB}\u{25B6}\u{25C0}\u{25FB}-\u{25FE}\u{2B1B}\u{2B1C}\u{2B50}\u{2B55}\u{00A9}\u{00AE}\u{2122}\u{203C}\u{2049}\u{FE0F}\u{200D}\u{20E3}]/gu;

// A bracketed / starred span is a stage direction when it IS one of these words, or
// OPENS with a theatrical verb and has at most three more words.
const DIRECTION_WHOLE = /^(?:pause|beat|a\s+beat|long\s+pause|dramatic\s+pause|silence|laughter|applause)$/i;
const DIRECTION_LEADING =
    /^(?:laugh\w*|chuckl\w*|giggl\w*|gasp\w*|snort\w*|sigh\w*|smil\w*|grin\w*|smirk\w*|cough\w*|clears?\s+(?:my\s+|his\s+|her\s+|the\s+)?throat|whisper\w*|shrug\w*|wink\w*|sniff\w*|groan\w*|tuts?|scoff\w*|cackl\w*|leans?\s+in|facepalm\w*|rolls?\s+(?:my\s+|his\s+|her\s+)?eyes|eye\s?roll\w*|pauses?\s+(?:for\s+effect|dramatically|briefly)|drum\s?roll|slow\s+clap\w*)(?:\s+[\p{L}']+){0,3}$/iu;

function isStageDirection(content: string): boolean {
    const c = content.trim().replace(/[.!?…]+$/u, '').trim();
    return c.length > 0 && c.length <= 40 && (DIRECTION_WHOLE.test(c) || DIRECTION_LEADING.test(c));
}

function withoutStageDirections(text: string): string {
    return text
        // Single asterisks only: the guards keep "**bold**" from pairing with a neighbouring "*sighs*".
        .replace(/(?<![*\p{L}\p{N}])\*(?!\*)([^*\n]{1,40}?)(?<!\*)\*(?![*\p{L}\p{N}])/gu, (m, content: string) => (isStageDirection(content) ? '' : m))
        .replace(/\(([^()\n]{1,40})\)/g, (m, content: string) => (isStageDirection(content) ? '' : m))
        .replace(/\[([^[\]\n]{1,40})\]/g, (m, content: string) => (isStageDirection(content) ? '' : m))
        .replace(/(^|\s)_([^_\n]{1,40})_(?=\s|$|[.,!?;:])/g, (m, lead: string, content: string) => (isStageDirection(content) ? lead : m));
}

const capitalised = (s: string): boolean => /^[A-Z]/.test(s);

/** "hahahaha" / "ha ha ha ha ha" → "ha ha"; "hehehe" → "he he". Case of the first letter is kept. */
function withoutLaughRuns(text: string): string {
    // A trailing comma belongs to the sentence, not the laugh: "ha ha ha ha, fine" keeps it.
    const beats = (m: string, two: string, Two: string): string => (capitalised(m) ? Two : two) + (/,\s*$/.test(m) ? ',' : '');
    return text
        .replace(/\ba?(?:ha[\s,-]*){3,}h?(?![\p{L}])/giu, (m) => beats(m, 'ha ha', 'Ha ha'))
        .replace(/\b(?:he[\s,-]*){3,}h?(?![\p{L}])/giu, (m) => beats(m, 'he he', 'He he'));
}

/** The same word, four or more times running ("no no no no no" / "no, no, no, no"): keep three. */
function withoutWordRuns(text: string): string {
    return text.replace(/\b([\p{L}']{2,})(?:[,\s]+\1\b){3,}/giu, (_m, word: string) => {
        const again = word === word.toUpperCase() ? word : word.toLowerCase();
        return `${word}, ${again}, ${again}`;
    });
}

/** A letter held past what a word needs: lower-case from three (not "www"), any other letter from four. */
function withoutStretchedLetters(text: string): string {
    return text
        // A triple only at a word's end ("sooo", "yesss"): mid-word it is real spelling (Schifffahrt, Kaffeeersatz).
        .replace(/(\p{Ll})\1{2,}(?!\p{L})/gu, (m, letter: string) => (letter === 'w' ? m : letter + letter))
        .replace(/(\p{Ll})\1{3,}/gu, (m, letter: string) => (letter === 'w' ? m : letter + letter))
        .replace(/(\p{L})\1{3,}/gu, '$1$1');
}

function withoutPunctuationRuns(text: string): string {
    return text
        .replace(/[!?]{2,}/g, (m) => (m.includes('?') ? '?' : '!'))
        .replace(/[¡¿]{2,}/g, (m) => (m.includes('¿') ? '¿' : '¡'))
        .replace(/[.]{4,}/g, '...')
        .replace(/…{2,}/g, '…');
}

/**
 * Clean one reply for speech. Returns the input unchanged when there is nothing to
 * clean, and never returns an empty string for a non-empty reply (a reply that was
 * ALL emoji or stage direction comes back as it was, so the call is never silent).
 */
export function cleanSpokenReply(reply: string): string {
    if (typeof reply !== 'string' || reply.length === 0) return reply;
    let out = reply.replace(EMOJI, '');
    out = withoutStageDirections(out);
    out = withoutLaughRuns(out);
    out = withoutWordRuns(out);
    out = withoutStretchedLetters(out);
    out = withoutPunctuationRuns(out);
    if (out === reply) return reply;
    out = out
        .replace(/[^\S\n]{2,}/g, ' ')
        .replace(/[^\S\n]+([.,!?;:])/g, '$1')
        .replace(/([,;:])\s*([.!?])/g, '$2')
        .replace(/^[\s,;:]+/, '')
        .replace(/[^\S\n]+\n/g, '\n')
        .trim();
    return out === '' ? reply : out;
}
