// Owner, 4 Dec 2026 ("add the whole cant do transfers yet"): while the banks Stash links only read (the beta: every UK link through
// Fena), a plain send ("send £20 to Jay") was already told it is not here yet, but every other way of asking Stash to move money was
// left to a model: "pay my rent", "set up a standing order" (answered with this week's bills), "schedule a payment", "can you move
// money", "why can't I send money", "when can I send money". Each gets one fixed line here, by rules, before any model.
//
// Rules only: nothing is saved, changed or sent. FAIL-SAFE (a user's sentence): only a text that plainly asks Stash to pay or move
// money, or asks why or when it can; a question about their own payments ("did I pay my rent", "when does my rent come out") is not one.
import type { UserState } from '../types';
import { normaliseText } from './rules';
import { sendMoneyOn } from '../features';
import { nextLinkCanPay } from '../bank/linkPays';
import { banksOf } from '../bank/banks';
import { PAY_BILLS_NOT_YET, SCHEDULE_NOT_YET, SEND_NOT_YET, SEND_WHEN, SEND_WHY } from '../copy/sendMoney';
import { CANT_MOVE_OWN } from '../copy/openChat';
import { howToCopy as howTo } from '../copy/howTo';

/** Sending is switched on, but no bank this person has can pay and the next one they link could not either (bank/linkPays.ts). */
export function cannotPayYet(state: UserState, env: Record<string, string | undefined> = process.env): boolean {
  return sendMoneyOn(env) && !banksOf(state).some((b) => b.provider === 'plaid' && !!b.credential) && !nextLinkCanPay(state.profile.phone, env);
}

const LEAD = /^(?:(?:so|ok|okay|um+|erm+|hi|hey|right|sorry|and|but|also|please|pls|plz|stash),?\s+)*/;
const ASKED = String.raw`(?:(?:can|could|will|would) (?:you|u|ya|stash) (?:please |pls |just )?|i (?:want|need) (?:you|u) to |i'?d like (?:you|u) to )`;
const BILL = String.raw`(?:rent|bills?|landlord|council tax|credit card|card|loan|invoice|mortgage|energy|gas|electric|electricity|water|phone|broadband|internet|subscriptions?|tax|fine|overdraft|klarna|things|stuff)`;

const WHY = [
  /^(?:why|how come)\b.*\b(?:can'?t|cannot|won'?t|not able to|unable to|not let me|doesn'?t let me|not allowed to)\b.*\b(?:send|transfer|pay (?:people|someone|anyone|my|a|bills?)|move money|make (?:a )?(?:payment|transfer)s?)\b/,
  /^(?:why|how come) (?:is|are|isn'?t|aren'?t) (?:sending(?: money)?|send money|(?:bank |money )?transfers?|paying people)\b/,
];
const WHEN = [
  /^when (?:can|will|could|do) (?:i|you|u|stash|we)\b.*\b(?:send (?:money|people|someone|cash)|transfer (?:money|cash)|pay (?:people|someone|bills|my bills)|move money|make (?:a )?(?:payment|transfer)s?|do (?:a )?(?:bank )?transfers?|start sending|be able to send|be able to transfer)\b/,
  /^when (?:is|are|will|does) (?:sending(?: money)?|send money|(?:bank |money )?transfers?|paying people|the (?:send|transfer|payments?) (?:feature|thing|option))\b.*\b(?:ready|coming|come|available|back|live|start|work(?:ing)?|launch(?:ing|ed)?|on|out|here)\b/,
];
// (Only the ask itself, with at most when or how: "pay off my loan or save" and "pay off my credit card faster" are asks for advice.)
const PAY_TAIL = String.raw`(?: bills?| payments?)?(?: (?:for me|please|pls|now|today|tomorrow|this (?:week|month)|every (?:week|month)|each (?:week|month)|monthly|weekly|automatically|on (?:the )?[\p{L}\d]+|(?:through|with|using|via) (?:you|u|stash)|from my (?:bank|account)))*`;
const PAY_THING = new RegExp(String.raw`^${ASKED}?(?:pay|settle|pay off) (?:for |off )?(?:(?:my|the|this|that|our|a|an|some) )?(?:[\p{L}']+ ){0,3}?${BILL}${PAY_TAIL}$`, 'u');
const THROUGH = /\bpay\b.*\b(?:through|with|using|via) (?:you|u|stash)$/;
const MAKE = /^(?:(?:can|could|will|would) (?:you|u|ya|stash) (?:please |pls |just )?|i (?:want|need|would like) to |i'?d like to |how (?:do|can) i |can i |let me )?(?:make|do|start) (?:a |an |any |another )?(?:bank |money )?(?:transfer|payment)s?\b(?! (?:link|request|reminder))/;
const SCHEDULE = [
  /\b(?:set ?up|create|start|schedule|book|arrange)\b.*\b(?:standing order|direct debit|scheduled payment|recurring (?:payment|transfer)|regular (?:payment|transfer))s?\b/,
  /^(?:(?:can|could|will|would) (?:you|u|ya|stash) (?:please |pls |just )?|i (?:want|need|would like) to |i'?d like to |how (?:do|can) i |can i )?(?:schedule|set ?up|book) (?:a |an |my |the )?(?:bank |money )?(?:payment|transfer)s?\b(?! (?:link|request|reminder))/,
];
const MOVE = /^(?:(?:can|could|will|would) (?:you|u|ya|stash) (?:please |pls |just )?|can i |how (?:do|can) i )?(?:move|shift|transfer) (?:my |some |any )?(?:money|cash|funds)\b/;
const OWN = /\b(?:between|savings?|saver|isa|my (?:own |other )?accounts?|account to account|one account to another)\b/;
const MOVE_OWN = /^(?:move|shift|put|transfer) [£]?\d[\d,]*(?:\.\d{1,2})?(?: quid| pounds?)? (?:to|into|in) (?:my |the )?(?:savings?|saver|isa|savings account|other account)(?: account)?$/;
const COST = [
  /^(?:is|are|does|do|will)\b.*\b(?:sending money|send money|(?:bank |money )?transfers?)\b.*\b(?:free|cost|charge|charged|fees?)\b/,
  /^how much (?:does|do|is|are|will)\b.*\b(?:send(?:ing)? money|(?:bank |money )?transfers?)\b/,
];

/** This person has a bank that can pay (an earlier link), so sending works for them whatever the next link could do. */
export function canPayNow(state: UserState, env: Record<string, string | undefined> = process.env): boolean {
  return sendMoneyOn(env) && banksOf(state).some((b) => b.provider === 'plaid' && !!b.credential);
}

/**
 * Live, 4 Dec 2026: on an account whose bank CAN pay, "why can't i send money" and "when can i send money" went to a model, which said
 * sending is "coming soon". For them it is here: how to do it, by rules. Null for anyone else and any other text.
 */
export function sendNowReply(state: UserState, raw: string, env: Record<string, string | undefined> = process.env): string | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim().replace(LEAD, '');
  if (!t || t.split(' ').length > 20 || !canPayNow(state, env)) return null;
  return WHY.some((re) => re.test(t)) || WHEN.some((re) => re.test(t)) ? `You can send money from your bank now. ${howTo.SEND}` : null;
}

/** The fixed line for a text that asks Stash to pay or move money while it cannot yet, or null (not one, or this person can send). */
export function sendBetaReply(state: UserState, raw: string, env: Record<string, string | undefined> = process.env): string | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim().replace(LEAD, '');
  if (!t || t.split(' ').length > 20 || !cannotPayYet(state, env)) return null;
  // (Something they did or are asking about, never an ask: "paid my rent", "did i pay my rent", "when does my rent come out".)
  if (/^(?:did|have|has|do i|does|is my|are my|what|which|who|where|how much (?:is|are|was|did))\b/.test(t)) return COST.some((re) => re.test(t)) ? SEND_NOT_YET : null;
  if (WHY.some((re) => re.test(t))) return SEND_WHY;
  if (WHEN.some((re) => re.test(t))) return SEND_WHEN;
  if (COST.some((re) => re.test(t))) return SEND_NOT_YET;
  if (SCHEDULE.some((re) => re.test(t))) return SCHEDULE_NOT_YET;
  if (PAY_THING.test(t) || THROUGH.test(t)) return PAY_BILLS_NOT_YET;
  if (MAKE.test(t)) return SEND_NOT_YET;
  if (MOVE.test(t)) return OWN.test(t) ? CANT_MOVE_OWN : SEND_NOT_YET;
  if (MOVE_OWN.test(t) && !state.goals.some((g) => /\b(?:savings?|saver|isa)\b/i.test(g.name))) return CANT_MOVE_OWN;
  return null;
}
