/**
 * lib/chatAmounts.ts
 *
 * Currency-amount detection for group-chat AI replies.
 *
 * Atlas / Solon answer in plain prose that frequently references money
 * ("Booking in the next 48h could save you £150"). We surface those figures two
 * ways in the redesigned chat:
 *   1. Inline — the amount itself is tinted emerald inside the bubble body.
 *   2. As a "transaction chip" — the headline figure is pulled out into a small
 *      pill under the AI message.
 *
 * This is a pure presentation layer over the model's existing text — no
 * structured output / backend change required. Anchored on a currency symbol or
 * a 3-letter ISO code so plain numbers ("48h", "2 weeks", "3 members") are never
 * mistaken for money.
 */

// Currency glyphs we recognise as an amount prefix. Extend via `extraSymbol`
// (the active goal's currency) so non-listed symbols still light up.
const BASE_SYMBOLS = '£$€₦₺₹¥₩₽﷼';
const ISO_CODES = 'USD|GBP|EUR|NGN|TRY|AED|CAD|OMR|EGP|GMD|INR|JPY|CHF|AUD|ZAR|SAR|QAR';

export interface AmountSegment {
    text: string;
    /** true → render highlighted (it is a currency amount). */
    isAmount: boolean;
}

export interface HeadlineAmount {
    /** The amount exactly as written, e.g. "£150" or "$1,200.50". */
    display: string;
    /** mint = saving / neutral, amber = an added cost. Drives chip colour. */
    tone: 'mint' | 'amber';
}

// Build a fresh global regex per call — a /g regex carries lastIndex state, so
// reusing a module-level instance across calls would skip matches.
function amountRegex(extraSymbol?: string): RegExp {
    // Only fold in a single, non-alphanumeric extra glyph — a multi-char fallback
    // like "CHF " would pollute the character class and match bare letters.
    const safeExtra =
        extraSymbol && extraSymbol.length === 1 && !/[a-z0-9]/i.test(extraSymbol) ? extraSymbol : '';
    const symbols = (BASE_SYMBOLS + safeExtra).replace(/[\]\\^-]/g, '\\$&');
    return new RegExp(
        // symbol-prefixed: £1,200.50  /  - $150.00  /  +€99
        `([-+]?\\s?[${symbols}]\\s?\\d[\\d,]*(?:\\.\\d+)?)` +
            // amount-then-code: 150 USD  /  1,200.50 GBP
            `|(\\b\\d[\\d,]*(?:\\.\\d+)?\\s?(?:${ISO_CODES})\\b)`,
        'gi',
    );
}

/**
 * Split `text` into ordered segments, flagging the currency amounts. Feed the
 * result to a <Text> renderer that styles `isAmount` segments differently.
 * Always returns at least one segment (the whole string when no amount found).
 */
export function parseAmountSegments(text: string, extraSymbol?: string): AmountSegment[] {
    if (!text) return [{ text: '', isAmount: false }];
    const re = amountRegex(extraSymbol);
    const out: AmountSegment[] = [];
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        // The pattern allows a space before the glyph, so a match on
        // "budget of £10" is " £10". That space belongs to the sentence, not
        // the figure — hand it back to the preceding plain run, or it is lost
        // and the body reads "budget of£10".
        const raw = m[0];
        const lead = /^\s+/.exec(raw)?.[0] ?? '';
        const amountStart = m.index + lead.length;
        if (amountStart > last) out.push({ text: text.slice(last, amountStart), isAmount: false });
        out.push({ text: raw.slice(lead.length).trim(), isAmount: true });
        last = m.index + raw.length;
        // Zero-length guard (defensive — the pattern always consumes ≥2 chars).
        if (m.index === re.lastIndex) re.lastIndex++;
    }
    if (last < text.length) out.push({ text: text.slice(last), isAmount: false });
    return out.length > 0 ? out : [{ text, isAmount: false }];
}

const SAVE_WORDS = /\b(sav|less|cheaper|discount|off|lower|reduc|under)/i;
const COST_WORDS = /\b(extra|add|adding|more|spend|cost|over|increase|pay)/i;

/**
 * Pull the headline amount for the transaction chip: the first currency figure
 * in the text. Tone is a light heuristic over the surrounding words (saving vs
 * added cost) — defaults to mint, matching the calm emerald of the mockup.
 */
export function pickHeadlineAmount(text: string, extraSymbol?: string): HeadlineAmount | null {
    if (!text) return null;
    const re = amountRegex(extraSymbol);
    const m = re.exec(text);
    if (!m) return null;
    const display = m[0].trim();
    const before = text.slice(Math.max(0, m.index - 16), m.index);
    let tone: HeadlineAmount['tone'] = 'mint';
    if (display.startsWith('+') || (COST_WORDS.test(before) && !SAVE_WORDS.test(before))) {
        tone = 'amber';
    }
    return { display, tone };
}
