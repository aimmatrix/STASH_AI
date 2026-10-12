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

export function solonConversationalTurnKind(message: string): SolonConversationalTurnKind {
    if (isToneOnlyComplaint(message)) return 'tone_complaint';
    const text = message.trim();
    if (/^(?:hi|hey|hello|good morning|good afternoon|good evening)[!.\s]*$/i.test(text)) return 'greeting';
    if (/^(?:ok(?:ay)?[,!.\s]*)?(?:thanks|thank you|cheers)(?:[,!.\s]+(?:that helps|that helped|got it|all good))?[!.\s]*$/i.test(text)) return 'thanks';
    if (/\b(?:already|just) (?:bought|spent|got|paid|ordered|booked)\b|\bi (?:bought|ordered|booked|paid for)\b/i.test(text)) return 'already_bought';
    return 'other';
}
