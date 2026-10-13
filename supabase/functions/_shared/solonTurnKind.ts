// Shared lexical classification for delivery only. No financial decision, state, profile or permission changes.
const TONE_COMPLAINT_RE = /\b(?:you(?:'re|\s+are)\s+(?:repeating|repetitive|boring|saying\s+the\s+same)|you\s+(?:keep\s+(?:saying|repeating)|already\s+(?:said|told)|said\s+that)|(?:said|told\s+me)\s+that\s+already|say\s+something\s+(?:different|else|new)|something\s+(?:different|else)\b|same\s+(?:thing|answer|line|joke)\s+again|stop\s+(?:repeating|saying\s+that|the\s+same)|change\s+it\s+up|mix\s+it\s+up|that'?s\s+(?:boring|repetitive)|so\s+repetitive)/i;
/** A new price, a number, or a "what about / instead" correction means the message is also a decision, not only a complaint. */
const CORRECTION_CUE_RE = /\d|[£$€₦]|\b(?:instead|what\s+about|how\s+about|what\s+if|actually|cheaper|cost[s]?|price)\b/i;

const NEW_FINANCIAL_NEED_RE = /\b(?:can(?:not|['’]t)\s+(?:afford|make|pay)|struggling|scared|rent\s+(?:is\s+)?due|how\s+(?:much|many)|what(?:['’]s|\s+is)\s+(?:my\s+)?balance)\b/i;

/**
 * An explicit complaint about HOW Solon answers ("you're repeating yourself, say
 * something different") with no price, number or correction in the same message.
 * Lexical and English only: a miss leaves the model's own tag, never a wrong one.
 */
export function isToneOnlyComplaint(message: string): boolean {
    return TONE_COMPLAINT_RE.test(message) && !CORRECTION_CUE_RE.test(message) && !NEW_FINANCIAL_NEED_RE.test(message);
}


export type SolonConversationalTurnKind = 'tone_complaint' | 'greeting' | 'thanks' | 'already_bought' | 'other';

const ADDRESSEE = String.raw`(?:solon|mate|bro|man|fam|bestie|mum|aunty|auntie|shifu|banker|recap|x+)`;
const GREETING_TURN_RE = new RegExp(String.raw`^(?:hi+|hey+|hello+|hiya|yo|good\s+(?:morning|afternoon|evening))(?:[,!.\s]+${ADDRESSEE})?(?:[,!.\s]+(?:how\s+are\s+(?:you|u)|how'?s\s+it\s+going|what'?s\s+up|you\s+ok(?:ay)?))?[!.?\s]*$`, 'i');
// Only thanks: "thanks", "thank you so much", "ok thanks, that helps", "cheers mate", "appreciate it".
// Anything else after it ("thanks, how much is left?", "thanks, it's £20 now") is a new turn, not a thank-you.
const INTENSIFIER = String.raw`(?:(?:really|so|truly|very|much|massively|honestly|genuinely)\s+)?`;
const THANKS_WORD = String.raw`(?:thanks|thank\s+(?:you|u)|thx|ty|tysm|cheers|ta|(?:i\s+)?${INTENSIFIER}appreciate\s+(?:it|that|this|you|the\s+help))`;
// What may sit around a thank-you without making it a new turn: "so much", "mate", "that's really helpful", "got it".
const THANKS_TAIL = String.raw`(?:so\s+much|a\s+lot|loads|very\s+much|again|${ADDRESSEE}|that\s+(?:helps|helped|makes\s+sense)|(?:that'?s|that\s+is|this\s+is|very|so|really)\s+${INTENSIFIER}(?:helpful|useful|great|perfect|brilliant|good\s+to\s+know)|(?:i\s+)?got\s+it|all\s+good|nice\s+one|you'?re\s+(?:the\s+best|a\s+star|a\s+legend)|legend|for\s+(?:that|this|the\s+help|helping|your\s+help)|${THANKS_WORD})`;
const THANKS_TURN_RE = new RegExp(String.raw`^(?:(?:ok(?:ay)?|cool|great|nice|perfect|brilliant|amazing|right|alright|aw+|ah+|oh|(?:that'?s|that\s+is)\s+${INTENSIFIER}(?:helpful|useful|great|perfect|brilliant))[,!.\s]+)*${THANKS_WORD}(?:[,!.\s]+${THANKS_TAIL})*[!.\s]*$`, 'i');
const ALREADY_BOUGHT_TURN_RE = /\b(?:already|just) (?:bought|spent|got|paid|ordered|booked)\b|\bi (?:bought|ordered|booked|paid for)\b/i;
// A question that points back at the purchase just made ("was it a mistake?", "can I afford it?") stays part of it.
const BACK_REFERENCE_RE = /\b(?:afford|keep|handle|cover|manage|return|justify)\s+(?:it|that|this|them)\b|\b(?:is|was|were)\s+(?:it|that|this|they)\s+(?:ok|okay|fine|a\s+mistake|bad|wise|smart|dumb|stupid|silly|too\s+much|worth\s+it)\b|\bdid\s+i\s+(?:mess|screw|blow|overspend|overdo)\b/i;

/** "I already bought the coffee. How much do I have left today?": the already-bought part is context; the question is the turn. */
function asksSomethingNew(text: string): boolean {
    return text.split(/(?<=[.!?])\s+|,\s+|\s+(?:but|so|and)\s+(?=(?:how|what|can|could|should|is|do|does|am|will|when)\b)/i)
        .some((s) => /\?\s*$/.test(s) && !ALREADY_BOUGHT_TURN_RE.test(s) && !BACK_REFERENCE_RE.test(s));
}

/**
 * The conversational shape of a turn, most specific first. Lexical and English
 * only; anything it cannot be sure of is 'other' and gets no extra instruction.
 */
export function solonConversationalTurnKind(message: string): SolonConversationalTurnKind {
    if (isToneOnlyComplaint(message)) return 'tone_complaint';
    const text = message.trim().replace(/[‘’ʼ]/g, "'").replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();
    if (GREETING_TURN_RE.test(text)) return 'greeting';
    if (THANKS_TURN_RE.test(text)) return 'thanks';
    if (ALREADY_BOUGHT_TURN_RE.test(text) && !asksSomethingNew(text)) return 'already_bought';
    return 'other';
}
