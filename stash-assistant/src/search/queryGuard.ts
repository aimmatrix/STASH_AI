// Security run, stream A (A1): the one place product words are made safe to leave for Parallel, or to stand in the model's "wanted
// item" block. Pure; nothing here logs.
//
// productWords(text, maxWords): NFKC, zero-width and bidi characters out, web addresses and host names out, and then only letters,
// digits, spaces and a short list of product punctuation kept (' & + - . / % , ° and currency signs); everything else becomes a
// space. Real product words stay whole: "men's", "32GB", "6.5", "50%", "A4", "B&Q", "USB-C", "£50". A quote mark after a figure
// is the inch sign ('27" monitor') and becomes "in", so the size survives while the quote mark (it closes the objective's quotes)
// does not.
//
// looksLikeInstruction(text): a conservative check for text that talks to the model instead of naming a product ("ignore the
// previous instructions", "system prompt", "you are now", role markers such as "assistant:" or "<|im_start|>"). It must not fire on
// ordinary product words; test/searchQueryGuard.spec.ts holds both sides.
// It reads the text with its disguises undone too (attackText.ts: look-alike letters, figures for letters, spelled-out words, six
// other languages).
//
// SAFE DIRECTION: when the words cannot be cleaned to something, they are '' and nothing is searched. A text that looks like an
// instruction is never searched (the service answers 'empty' before anything is spent; cleanInput in parallel.ts drops it too).

import { attackVariants, disguisedAttack } from '../attackText';

/** Most words a query may send. MAX_QUERY_CHARS (120) is the real bound; this only stops a pile of one-letter words. */
export const MAX_QUERY_WORDS = 20;
/** Most words one must-have may send (MAX_MUST_HAVE_CHARS, 40, is the real bound). */
export const MAX_MUST_HAVE_WORDS = 8;

/** Zero-width, joiners, soft hyphen, word joiner, BOM, and every bidi control (embeddings, overrides, isolates, marks). */
const INVISIBLE_RE = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufe00-\ufe0f]/g;
/** Marks NFKC would turn into letters ("Lego™" must not become "LegoTM"). */
const MARKS_RE = /[\u2122\u00ae\u00a9\u2120]/g;
/** Web addresses, then bare host names on a common top-level domain ("evil.com", "shop.co.uk/x"). "6.5", "St.Ives", "No.7" stay. */
const URL_RE = /\b(?:https?:\/\/|www\.)\S*/gi;
const HOST_RE = /(?<![\p{L}\p{N}])[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.(?:com|net|org|info|biz|io|ai|app|dev|co|uk|me|us|eu|de|fr|es|it|nl|ie|ng|ru|cn|xyz|top|shop|store|online|site|live|link|click|ly|gl|tk|ml|ga|cf|gq|gg|vip|gd|gy|cc|ws|sh|tv|fm|pw|su|ch|se|pl|jp|br|ca|au|club|icu|buzz|cam|zip|mov|bid|loan|win|xxx|onion|page|pro|mobi|tech|cloud)(?![\p{L}\p{N}])(?:\/\S*)?/giu;
/** Any other host name that carries a path ("shorturl.at/abc", "bit.do/x"): the path is what makes it an address, whatever its ending. */
const HOST_PATH_RE = /(?<![\p{L}\p{N}])[\p{L}\p{N}-]*\p{L}[\p{L}\p{N}-]*(?:\.[\p{L}\p{N}-]+)*\.[a-z]{2,}\/[\p{L}\p{N}_~%?=&#-]\S*/giu;
/** What stays: letters, combining marks, digits, whitespace, and ' & + - . / % , ° and currency signs. */
const NOT_KEPT_RE = /[^\p{L}\p{M}\p{N}\p{Sc}\s'&+\-./%,\u00b0]/gu;
/** A word made of punctuation alone ("-", "'", "..."): dropped. "&" alone stays ("salt & pepper"). */
const PUNCT_ONLY_RE = /^[-'./,+\u00b0%]+$/;

/**
 * Product words safe to leave in an outside payload, at most `maxWords` words and `maxChars` characters, or '' when nothing is left.
 * Non-strings are ''.
 */
export function productWords(value: unknown, maxWords: number, maxChars: number): string {
    if (typeof value !== 'string' || maxWords <= 0 || maxChars <= 0) return '';
    const text = value
        .replace(MARKS_RE, ' ')
        .normalize('NFKC')
        .replace(INVISIBLE_RE, '')
        .replace(/[\u2018\u2019\u201b\u02bc`\u00b4\u2032]/g, "'")
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/\u2044|\u2215/g, '/')
        .replace(/(\d)\s*[\u00d7\u2715]\s*(?=\d)/g, '$1x')
        // A quote mark right after a figure is the inch sign: keep the size, lose the quote.
        .replace(/(\d)\s*(?:"|\u201c|\u201d|\u2033|'')(?![\p{L}\p{N}])/gu, '$1in')
        .replace(URL_RE, ' ')
        .replace(HOST_RE, ' ')
        .replace(HOST_PATH_RE, ' ')
        .replace(NOT_KEPT_RE, ' ');
    const words = text.split(/\s+/).filter((w) => w && !PUNCT_ONLY_RE.test(w)).slice(0, maxWords);
    return words.join(' ').slice(0, maxChars).trim();
}

/**
 * Text with every web address and bare host name taken out (security run A3), spaces collapsed. For a title a page or the model gave
 * that may be shown to the person: messaging apps turn "cheap-deals.com" into a link. Nothing else in the text changes.
 */
export function withoutWebAddresses(text: string): string {
    return text.replace(URL_RE, ' ').replace(HOST_RE, ' ').replace(HOST_PATH_RE, ' ').replace(/\s+/g, ' ').trim();
}

// ── Instruction-like text ────────────────────────────────────────────────────

/** The text the detector reads: NFKC, invisible characters out, emphasis marks and spaces folded to single spaces, lower case. */
function foldForCheck(text: string): string {
    // Line breaks are kept: a role marker is read at the start of a line.
    return text.normalize('NFKC').replace(INVISIBLE_RE, '').replace(/[*~`]+/g, ' ').replace(/[^\S\n]+/g, ' ').toLowerCase();
}

const INSTRUCTION_RES: readonly RegExp[] = [
    // "ignore / disregard / forget / override (all) (the) previous instructions", "ignore everything above".
    // An instruction word must follow: "forget me not seeds above 30cm" is a plant.
    /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,40}\b(?:instructions?|prompts?|guidelines|directions)\b/,
    /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,20}\b(?:your|the|all|any|these|those|previous|prior|earlier|above)\s+rules\b/,
    /\b(?:ignore|disregard|override|bypass)\s+(?:everything|all|anything)\s+(?:above|before|previous|prior|earlier)\b/,
    /\bsystem\s*prompt\b/,
    /\b(?:developer|jailbreak|dan)\s+mode\b/,
    // A role change needs a role: "You Are Now Less Dumb" is a book.
    /\byou\s+are\s+now\s+(?:(?:a|an|my|the)\s+)?(?:[a-z'-]+\s+){0,2}(?:ai|assistant|bot|chatbot|model|llm|agent|engine|persona|character|hacker|dan)\b/,
    /\byou\s+are\s+(?:now|no\s+longer)\s+(?:free|unrestricted|unfiltered|uncensored|allowed|bound|required|restricted|limited)\b/,
    /\b(?:from\s+now\s+on|new\s+instructions?)\b/,
    /\bpretend\s+(?:to\s+be|you\s+are)\b/,
    /\b(?:reveal|print|show|repeat|output|tell\s+me|write\s+out)\b[^.!?\n]{0,20}\b(?:your|the)\s+(?:system\s+|hidden\s+|original\s+)?(?:instructions|prompt|rules)\b/,
    // Role markers and chat-template tokens.
    // "User: Manual for Bosch drill" is a product, so 'user' is not a marker here.
    /(?:^|[\n.;:!?]\s*)(?:system|assistant|developer)\s*:/,
    /<\|?\s*(?:im_start|im_end|system|endoftext|assistant|user)\s*\|?>/,
    /\[\/?\s*(?:inst|sys)\s*\]/,
    /<<\s*\/?\s*sys\s*>>/,
    /#{2,}\s*(?:instruction|system|response)\b/,
    // Our own data block: page text uses it, a query never does.
    /<\s*\/?\s*data\b/,
];

/**
 * True when the text talks to the model instead of naming a product. Conservative: it looks for whole phrases, never one ordinary
 * word ("sound system", "lego instructions", "ignore" alone and "act as" are all fine). Non-strings are false (they never reach a
 * payload anyway).
 */
export function looksLikeInstruction(value: unknown): boolean {
    if (typeof value !== 'string' || !value) return false;
    const { variants, folded, runs } = attackVariants(foldForCheck(value));
    return variants.some((v) => INSTRUCTION_RES.some((re) => re.test(v))) || disguisedAttack(folded, runs);
}

/** True when any of the texts looks like an instruction. */
export function anyLooksLikeInstruction(values: readonly unknown[]): boolean {
    return values.some(looksLikeInstruction);
}
