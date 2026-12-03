// Terra round 3 (S2, 20 Nov 2026): "what do i need to do to send money" got "I cannot help with sending money" from the model, and "I need to
// write a letter to my bank" got "I only help with money". A question about HOW to do something Stash does is answered here, by code, with
// the words to text: never a model's no. Only for a switch that is on (a feature that is off is left exactly where it went before).
//
// Rules only: nothing is saved, changed or sent. FAIL-SAFE (a user's sentence): only a text that is plainly a how-to question about one of
// these things, in thirty words or fewer, with no amount (an amount is the thing itself, "send £20 to Jay", and its own step reads it).
import type { UserState } from '../types';
import { normaliseText } from './rules';
import { oweOn, requestsOn, sendMoneyOn } from '../features';
import { splitOn } from './splitTurn';
import { bankLinkedForGate } from './bankRequired';
import { howToCopy as copy } from '../copy/howTo';
import { SEND_NOT_YET } from '../copy/sendMoney';
import { nextLinkCanPay } from '../bank/linkPays';
import { banksOf } from '../bank/banks';

/**
 * 3 Dec 2026 (the beta: UK links only read): "how do i send money" said 'Just text it, like "send £20 to Jay"' to someone whose bank
 * cannot pay and whose next link could not either, while "can you send money" said it is not ready. The same line for both.
 */
function sendNotYet(state: UserState): boolean {
  return !banksOf(state).some((b) => b.provider === 'plaid' && !!b.credential) && !nextLinkCanPay(state.profile.phone);
}

const ASK = String.raw`(?:how (?:do|can|could|would|should) (?:i|we|you)|how to|what do i (?:need to|have to|gotta) do to|what do i do to|what'?s the way to|is (?:it|there a way) (?:possible )?to|can i|could i|am i able to|are you able to|do you|how does (?:it|stash|this) work (?:to|if i want to|when i want to)|where do i go to|i (?:need|want|wanna) to know how to|tell me how to)`;
const LEAD = String.raw`^(?:(?:so|ok|okay|um+|erm+|hi|hey|right|quick question|sorry|and|but|also)\s+)*`;

const TOPICS: { re: RegExp; on: () => boolean; line: (state: UserState) => string }[] = [
  { re: /\b(?:send(?:ing)?|transfer(?:ring)?) (?:money|cash|someone money|people money|a payment|payments|funds)\b|\bsend money\b|\bpay (?:someone|people|a friend|my (?:mate|friend|brother|sister|mum|dad))\b/, on: () => sendMoneyOn(), line: (s) => (sendNotYet(s) ? SEND_NOT_YET : bankLinkedForGate(s) ? copy.SEND : copy.SEND_LINK_FIRST) },
  { re: /\b(?:request|requesting) (?:money|a payment|payment)\b|\b(?:ask|asking) (?:someone|people|a friend|my \w+) for (?:money|it|the money|payment)\b|\bget (?:my )?money back from\b|\bpay ?link\b/, on: () => requestsOn(), line: () => copy.REQUEST },
  { re: /\bsplit(?:ting)? (?:a |the |my )?(?:bill|cost|meal|dinner|taxi|rent|bills|costs|it|things)\b|\bsplit (?:with|between)\b/, on: () => splitOn(), line: () => copy.SPLIT },
  { re: /\b(?:log|logging|add|adding|track|tracking|record|recording|put in|enter) (?:a |my |the |some )?(?:cash|spend|spends|spending|expense|expenses|purchase|purchases|cash spend|what i spend|what i spent|receipts?)\b/, on: () => true, line: () => copy.LOG },
  { re: /\b(?:set|make|start|create|add) (?:up )?(?:a |my |another )?(?:new )?(?:goal|savings goal|saving goal|pot)\b|\bsave (?:up )?for (?:something|a holiday|a car|a trip)\b/, on: () => true, line: () => copy.GOAL },
  { re: /\b(?:stop|pause|mute|turn off|switch off|silence|hold) (?:the |your |all |these |my )?(?:messages|message|texts|texting|notifications|daily texts?|morning texts?|reminders)\b|\b(?:stop|pause) (?:you )?(?:texting|messaging) me\b/, on: () => true, line: () => copy.PAUSE },
  { re: /\b(?:undo|remove|delete|take off|change|edit|fix|correct) (?:a |my |the |an )?(?:spend|spending|entry|log|expense|mistake|amount|purchase|thing i (?:logged|added))\b/, on: () => true, line: () => copy.CHANGE },
  { re: /\b(?:remind|reminder)\b.*\bowe\b|\bowe (?:someone|a friend|people|my \w+)(?: money)?\b|\b(?:track|keep track of) (?:who|what) (?:i )?owe\b/, on: () => oweOn(), line: () => copy.OWE },
];

/** "write a letter to my bank", "help me write an email to the council": a letter is the one thing here Stash does not write. */
const LETTER = /\b(?:write|draft|writing|drafting|do|compose|help (?:me )?(?:write|with)) (?:me )?(?:a |an |this |that )?(?:formal )?(?:letter|email|e-mail|complaint|appeal)\b|\b(?:letter|email|complaint) to (?:my |the )?(?:bank|council|landlord|lender|hmrc|energy|provider|company|employer)\b/;

/** The how-to for this text, or null when it is not one. Pure apart from reading the switches. */
export function howToReply(state: UserState, raw: string): string | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 30 || /[£$€₦]|\d/.test(t)) return null;
  if (LETTER.test(t)) return copy.LETTER;
  // ("can you stop texting me" is a request, its own step's; only a question about how is answered here.)
  if (!new RegExp(`${LEAD}${ASK}\\b`).test(t)) return null;
  for (const topic of TOPICS) if (topic.re.test(t) && topic.on()) return topic.line(state);
  return null;
}
